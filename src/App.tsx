import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  KeyRound,
  Lock,
  Menu,
  MessageCircle,
  Phone,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { CopyField } from './components/CopyField';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  Sidebar,
  type NavSection,
  type ThemeMode,
  type VisitorStats,
} from './components/Sidebar';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  LOCKED_CONFIG,
  aesEncrypt,
  cleanUser,
  formatReadableTimestamp,
} from './utils/crypto';

const SUPPORT_PHONE = '258871438092';
const WHATSAPP_CHANNEL_URL =
  'https://whatsapp.com/channel/0029VbDWsQM8vd1L9aQIYJ29';
const HOURS_24_MS = 24 * 60 * 60 * 1000;
const COOLDOWN_5H_MS = 5 * 60 * 60 * 1000;

const THEME_STORAGE_KEY = 'app_theme_mode';
const DEVICE_ID_STORAGE_KEY = 'app_device_id';
const DEVICE_TOKEN_STORAGE_KEY = 'app_single_device_token';
const CHANNEL_JOINED_STORAGE_KEY = 'app_whatsapp_channel_joined';
const VISITOR_STATS_STORAGE_KEY = 'app_visitor_stats';

interface StoredDeviceToken {
  token: string;
  createdAtMs: number;
  expiresAtMs: number;
  nextAllowedAtMs: number;
  deviceId: string;
}

interface PricingPlan {
  id: string;
  duration: string;
  price: string;
  summary: string;
  featured?: boolean;
  whatsappText: string;
}

const PRICING_PLANS: PricingPlan[] = [
  {
    id: '2-dias',
    duration: '2 Dias',
    price: '25 MT',
    summary: '48 horas de acesso contínuo com ativação rápida.',
    whatsappText: 'Olá! Gostaria de comprar um token de 2 dias por 25 MT.',
  },
  {
    id: '7-dias',
    duration: '7 Dias',
    price: '50 MT',
    summary: 'Uma semana inteira sem precisar esperar 5 horas.',
    whatsappText: 'Olá! Gostaria de comprar um token de 7 dias por 50 MT.',
  },
  {
    id: '31-dias',
    duration: '31 Dias',
    price: '150 MT',
    summary: 'Um mês completo com o menor custo diário.',
    featured: true,
    whatsappText: 'Olá! Gostaria de comprar um token de 31 dias por 150 MT.',
  },
];

function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return 'dispositivo-local';
  }
}

function readStoredDeviceToken(deviceId: string): StoredDeviceToken | null {
  try {
    const raw = localStorage.getItem(DEVICE_TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDeviceToken>;

    if (
      typeof parsed.token === 'string' &&
      typeof parsed.expiresAtMs === 'number' &&
      parsed.deviceId === deviceId &&
      parsed.expiresAtMs > Date.now()
    ) {
      const inferredCreatedAt =
        typeof parsed.createdAtMs === 'number'
          ? parsed.createdAtMs
          : parsed.expiresAtMs - HOURS_24_MS;
      const inferredNextAllowed =
        typeof parsed.nextAllowedAtMs === 'number'
          ? parsed.nextAllowedAtMs
          : inferredCreatedAt + COOLDOWN_5H_MS;

      return {
        token: parsed.token,
        createdAtMs: inferredCreatedAt,
        expiresAtMs: parsed.expiresAtMs,
        nextAllowedAtMs: inferredNextAllowed,
        deviceId: parsed.deviceId,
      };
    }

    localStorage.removeItem(DEVICE_TOKEN_STORAGE_KEY);
    return null;
  } catch {
    return null;
  }
}

function readChannelJoined(): boolean {
  try {
    return localStorage.getItem(CHANNEL_JOINED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function readCachedVisitorStats(): VisitorStats | null {
  try {
    const raw = localStorage.getItem(VISITOR_STATS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<VisitorStats>;
    if (
      typeof parsed.uniqueVisitors === 'number' &&
      typeof parsed.totalVisits === 'number'
    ) {
      return {
        uniqueVisitors: parsed.uniqueVisitors,
        totalVisits: parsed.totalVisits,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function formatRemainingTime(ms: number): string {
  if (ms <= 0) return '00:00:00';
  const totalSeconds = Math.ceil(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export default function App() {
  const isOnline = useOnlineStatus();

  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark')
        ? 'dark'
        : 'light';
    }
    return 'light';
  });

  const [activeSection, setActiveSection] = useState<NavSection>('gerador');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const [deviceId] = useState<string>(() => getOrCreateDeviceId());
  const [tokenRecord, setTokenRecord] = useState<StoredDeviceToken | null>(() =>
    readStoredDeviceToken(getOrCreateDeviceId())
  );
  const [channelJoined, setChannelJoined] = useState<boolean>(() =>
    readChannelJoined()
  );
  const [verifyingChannel, setVerifyingChannel] = useState<boolean>(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [phoneCopied, setPhoneCopied] = useState<boolean>(false);

  const [visitorStats, setVisitorStats] = useState<VisitorStats | null>(() =>
    readCachedVisitorStats()
  );
  const [visitorLoading, setVisitorLoading] = useState<boolean>(true);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    let cancelled = false;

    async function recordVisit() {
      if (!navigator.onLine) {
        if (!cancelled) setVisitorLoading(false);
        return;
      }

      try {
        const res = await fetch('/api/visitors/hit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ visitorId: deviceId }),
        });

        if (!res.ok) throw new Error('Visitor endpoint error');
        const data = (await res.json()) as VisitorStats;
        if (!cancelled) {
          setVisitorStats(data);
          try {
            localStorage.setItem(
              VISITOR_STATS_STORAGE_KEY,
              JSON.stringify(data)
            );
          } catch {
            // Ignore storage errors
          }
        }
      } catch {
        // Offline fallback uses cached count
      } finally {
        if (!cancelled) setVisitorLoading(false);
      }
    }

    recordVisit();
    return () => {
      cancelled = true;
    };
  }, [deviceId]);

  useEffect(() => {
    if (!tokenRecord) return;
    if (
      Date.now() >= tokenRecord.nextAllowedAtMs &&
      Date.now() >= tokenRecord.expiresAtMs
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= tokenRecord.expiresAtMs) {
        try {
          localStorage.removeItem(DEVICE_TOKEN_STORAGE_KEY);
        } catch {
          // Ignore
        }
        setTokenRecord(null);
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [tokenRecord]);

  const cooldownRemainingMs = tokenRecord
    ? Math.max(0, tokenRecord.nextAllowedAtMs - nowMs)
    : 0;
  const isCooldownActive = cooldownRemainingMs > 0;
  const canGenerateToken = channelJoined && !isCooldownActive;

  const handleChannelTaskClick = () => {
    if (channelJoined || verifyingChannel) return;
    setVerifyingChannel(true);
    window.setTimeout(() => {
      setVerifyingChannel(false);
      setChannelJoined(true);
      try {
        localStorage.setItem(CHANNEL_JOINED_STORAGE_KEY, 'true');
      } catch {
        // Ignore storage errors
      }
    }, 3000);
  };

  const handleGenerateToken = () => {
    if (!channelJoined) return;

    const current = Date.now();
    setNowMs(current);

    const existing = readStoredDeviceToken(deviceId);
    if (existing && current < existing.nextAllowedAtMs) {
      setTokenRecord(existing);
      return;
    }

    const expirationMs = current + HOURS_24_MS;
    const nextAllowedMs = current + COOLDOWN_5H_MS;
    const sanitizedUser = cleanUser(LOCKED_CONFIG.username);
    const rawPayload = `${sanitizedUser}|${expirationMs}|${LOCKED_CONFIG.msisdn}|${LOCKED_CONFIG.secret}`;
    const encrypted = aesEncrypt(rawPayload, LOCKED_CONFIG.masterPassword);

    const record: StoredDeviceToken = {
      token: encrypted,
      createdAtMs: current,
      expiresAtMs: expirationMs,
      nextAllowedAtMs: nextAllowedMs,
      deviceId,
    };

    try {
      localStorage.setItem(DEVICE_TOKEN_STORAGE_KEY, JSON.stringify(record));
    } catch {
      // Ignore storage errors
    }
    setTokenRecord(record);
  };

  const handleCopySupportPhone = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_PHONE);
      setPhoneCopied(true);
      window.setTimeout(() => setPhoneCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const getWhatsappUrl = (text: string) =>
    `https://wa.me/${SUPPORT_PHONE}?text=${encodeURIComponent(text)}`;

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 transition-colors duration-150">
      {/* Sidebar Menu */}
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        theme={theme}
        onChangeTheme={setTheme}
        isOnline={isOnline}
        visitorStats={visitorStats}
        visitorLoading={visitorLoading}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        whatsappChannelUrl={WHATSAPP_CHANNEL_URL}
      />

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Contextual Top Bar */}
        <header className="sticky top-0 z-10 h-16 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-sm px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu lateral"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <span className="text-sm font-medium text-slate-600 dark:text-slate-400 truncate">
              <span className="text-slate-900 dark:text-white font-semibold lg:hidden">
                Gerador de Tokens
              </span>
              <span className="hidden lg:inline">
                Início · Acesso gratuito de 24h
              </span>
            </span>
          </div>

          <div className="flex items-center gap-5 shrink-0">
            <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0">
              <Users
                className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500"
                aria-hidden="true"
              />
              <span>
                {visitorStats
                  ? `${visitorStats.uniqueVisitors.toLocaleString('pt-PT')} ${
                      visitorStats.uniqueVisitors === 1 ? 'visitante' : 'visitantes'
                    }`
                  : visitorLoading
                    ? 'A carregar...'
                    : '0 visitantes'}
              </span>
            </div>

            <a
              href="#suporte"
              onClick={() => setActiveSection('suporte')}
              className="hidden sm:inline-flex items-center justify-center px-3.5 py-2 min-h-[38px] bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 border border-transparent dark:border-slate-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Comprar Acesso
            </a>
          </div>
        </header>

        <main className="flex-1 max-w-4xl w-full mx-auto px-6 py-8 sm:py-10 space-y-12">
          {/* 1. Ordered Generator Flow: Passo 1 -> Passo 2 -> Token */}
          <section id="gerador" className="space-y-6">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Gratuito</span>
                <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">·</span>
                <span>Validade 24h</span>
                <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">·</span>
                <span>1 dispositivo</span>
                <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">·</span>
                <span>Novo token a cada 5h</span>
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
                Gerar Token de Acesso
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Siga os dois passos abaixo para receber o seu token gratuito de 24 horas.
              </p>
            </div>

            <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs divide-y divide-slate-100 dark:divide-slate-800">
              {/* Step 1: WhatsApp Channel */}
              <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    {channelJoined && (
                      <CheckCircle2
                        className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <span>01. Entrar no Canal do WhatsApp</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {channelJoined
                      ? 'Canal confirmado. O botão de gerar token já está liberado.'
                      : verifyingChannel
                        ? 'A confirmar a sua entrada no canal...'
                        : 'Entre no nosso canal oficial para desbloquear o gerador.'}
                  </p>
                </div>

                <a
                  href={WHATSAPP_CHANNEL_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleChannelTaskClick}
                  className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    channelJoined
                      ? 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  <span>{channelJoined ? 'Abrir Canal' : 'Entrar no Canal'}</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>

              {/* Step 2: Generate 24h Token */}
              <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    02. Gerar Token de 24 Horas
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {!channelJoined
                      ? 'Complete o Passo 01 primeiro para liberar este botão.'
                      : isCooldownActive
                        ? 'Aguarde o fim da contagem de 5 horas para gerar outro.'
                        : 'Clique para gerar o seu token exclusivo para este dispositivo.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleGenerateToken}
                  disabled={!canGenerateToken}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {!channelJoined ? (
                    <>
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {verifyingChannel ? 'A confirmar...' : 'Bloqueado'}
                      </span>
                    </>
                  ) : isCooldownActive ? (
                    <>
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="tabular-nums">
                        Aguarde {formatRemainingTime(cooldownRemainingMs)}
                      </span>
                    </>
                  ) : (
                    <>
                      <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Gerar Token (24h)</span>
                    </>
                  )}
                </button>
              </div>

              {/* Step 3: Output Token */}
              <div className="p-6 space-y-3">
                <CopyField
                  id="tokenOutput"
                  label="03. Seu Token"
                  value={tokenRecord?.token ?? ''}
                  placeholder="O seu token de 24 horas aparecerá aqui..."
                />

                {tokenRecord && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 tabular-nums">
                      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        Expira em {formatReadableTimestamp(tokenRecord.expiresAtMs)}
                      </span>
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {isCooldownActive
                        ? `Próximo token às ${formatReadableTimestamp(tokenRecord.nextAllowedAtMs)}`
                        : 'Já pode gerar outro token'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 2. Pricing Table */}
          <section id="planos" className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
                Tabela de Preços
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Prefere mais tempo sem esperar 5 horas? Escolha um plano prolongado.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
              {PRICING_PLANS.map((plan) => (
                <article
                  key={plan.id}
                  className={`flex flex-col justify-between bg-white dark:bg-[#0F172A] rounded-2xl p-6 border transition-shadow ${
                    plan.featured
                      ? 'border-red-300 dark:border-red-800/80 shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 shadow-xs'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                        {plan.duration}
                      </h3>
                      {plan.featured && (
                        <span className="text-xs font-medium text-[#DC2626] dark:text-red-400">
                          Mais vantajoso
                        </span>
                      )}
                    </div>

                    <p className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums">
                      {plan.price}
                    </p>

                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {plan.summary}
                    </p>
                  </div>

                  <div className="pt-5 mt-5 border-t border-slate-100 dark:border-slate-800">
                    <a
                      href={getWhatsappUrl(plan.whatsappText)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        plan.featured
                          ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
                          : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Comprar · {plan.price}</span>
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* 3. Direct Support */}
          <section
            id="suporte"
            className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-5"
          >
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Suporte para Compras
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Fale connosco pelo número{' '}
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {SUPPORT_PHONE}
                </span>{' '}
                para ativar planos de 2, 7 ou 31 dias.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopySupportPhone}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[40px] bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {phoneCopied ? (
                  <>
                    <Check
                      className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                    <span className="text-emerald-700 dark:text-emerald-400">
                      Copiado
                    </span>
                  </>
                ) : (
                  <>
                    <Copy
                      className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400"
                      aria-hidden="true"
                    />
                    <span>Copiar</span>
                  </>
                )}
              </button>

              <a
                href={`tel:+${SUPPORT_PHONE}`}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[40px] bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <Phone
                  className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400"
                  aria-hidden="true"
                />
                <span>Ligar</span>
              </a>

              <a
                href={getWhatsappUrl('Olá! Quero comprar um token de acesso.')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
            </div>
          </section>
        </main>

        <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] py-5 px-6">
          <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Gerador de Tokens · Funciona offline · 1 dispositivo</span>
            <span className="tabular-nums">Suporte: {SUPPORT_PHONE}</span>
          </div>
        </footer>
      </div>

      <OfflineIndicator />
    </div>
  );
}
