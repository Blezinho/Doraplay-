import {
  Check,
  Clock,
  Copy,
  KeyRound,
  Lock,
  MessageCircle,
  Moon,
  Phone,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { CopyField } from './components/CopyField';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  LOCKED_CONFIG,
  aesEncrypt,
  cleanUser,
  formatReadableTimestamp,
} from './utils/crypto';

const SUPPORT_PHONE = '258871438092';
const HOURS_24_MS = 24 * 60 * 60 * 1000;
const COOLDOWN_5H_MS = 5 * 60 * 60 * 1000;

const THEME_STORAGE_KEY = 'app_theme_mode';
const DEVICE_ID_STORAGE_KEY = 'app_device_id';
const DEVICE_TOKEN_STORAGE_KEY = 'app_single_device_token';

type ThemeMode = 'light' | 'dark';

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
    summary: 'Uma semana inteira sem precisar gerar novos tokens.',
    whatsappText: 'Olá! Gostaria de comprar um token de 7 dias por 50 MT.',
  },
  {
    id: '31-dias',
    duration: '31 Dias',
    price: '150 MT',
    summary: 'Um mês completo com o melhor custo-benefício diário.',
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

  const [deviceId] = useState<string>(() => getOrCreateDeviceId());
  const [tokenRecord, setTokenRecord] = useState<StoredDeviceToken | null>(() =>
    readStoredDeviceToken(getOrCreateDeviceId())
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [phoneCopied, setPhoneCopied] = useState<boolean>(false);

  // Sync theme class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  // Live 1-second ticker while within the 5h cooldown window
  useEffect(() => {
    if (!tokenRecord) return;
    if (Date.now() >= tokenRecord.nextAllowedAtMs && Date.now() >= tokenRecord.expiresAtMs) {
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

  const handleGenerateToken = () => {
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
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 transition-colors duration-150">
      {/* Top Bar Contract: Brand — Nav Links — 1 Action */}
      <header className="sticky top-0 z-10 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#gerador"
            className="text-base font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            Gerador de Tokens
          </a>

          <nav className="hidden sm:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
            <a
              href="#gerador"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Token 24h
            </a>
            <a
              href="#planos"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Preços
            </a>
            <a
              href="#suporte"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Suporte
            </a>
          </nav>

          <a
            href={getWhatsappUrl('Olá! Quero comprar um token de acesso.')}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 border border-transparent dark:border-slate-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Suporte</span>
          </a>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-8 sm:py-10 space-y-12">
        {/* Compact Workspace Utility Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            {isOnline ? (
              <Wifi
                className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                aria-hidden="true"
              />
            ) : (
              <WifiOff
                className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0"
                aria-hidden="true"
              />
            )}
            <span>
              {isOnline ? 'Pronto para uso offline' : 'Modo offline ativo'}
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
              ·
            </span>
            <span>1 dispositivo</span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
              ·
            </span>
            <span>Novo token a cada 5h</span>
          </div>

          <div className="flex items-center gap-2.5">
            <PWAInstallButton />

            <div
              role="group"
              aria-label="Escolher tema"
              className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              <button
                type="button"
                onClick={() => setTheme('light')}
                aria-pressed={theme === 'light'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  theme === 'light'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Claro</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                aria-pressed={theme === 'dark'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-slate-800 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Escuro</span>
              </button>
            </div>
          </div>
        </div>

        {/* Section 1: Organized 2-Column Generator & Rules/Support */}
        <section
          id="gerador"
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
        >
          {/* Left Column: 24h Token Generator */}
          <div className="lg:col-span-7 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xs flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span>Acesso gratuito</span>
                  <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">
                    ·
                  </span>
                  <span>Validade de 24 horas</span>
                </p>
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
                  Gerar Token de Acesso
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Gere um token válido por 24 horas para este dispositivo. Após gerar, poderá emitir outro passadas 5 horas.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={handleGenerateToken}
                  disabled={isCooldownActive}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[46px] bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-600 dark:disabled:text-slate-400 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isCooldownActive ? (
                    <>
                      <Lock className="w-4 h-4" aria-hidden="true" />
                      <span className="tabular-nums">
                        Aguarde {formatRemainingTime(cooldownRemainingMs)}
                      </span>
                    </>
                  ) : (
                    <>
                      <KeyRound className="w-4 h-4" aria-hidden="true" />
                      <span>Gerar Token (24h)</span>
                    </>
                  )}
                </button>

                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {isCooldownActive
                    ? 'Intervalo de 5 horas em contagem'
                    : 'Disponível para gerar agora'}
                </span>
              </div>
            </div>

            <div className="pt-6 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <CopyField
                id="tokenOutput"
                label="Token deste dispositivo"
                value={tokenRecord?.token ?? ''}
                placeholder="Clique em Gerar Token (24h) para obter o código..."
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

          {/* Right Column: Usage Rules & Quick Support */}
          <aside
            id="suporte"
            className="lg:col-span-5 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xs flex flex-col justify-between gap-6"
          >
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Como funciona
              </h2>

              <ol className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                <li className="py-3 first:pt-0 space-y-0.5">
                  <p className="font-medium text-slate-900 dark:text-slate-100">
                    01. Validade de 24 horas
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Cada token gerado funciona durante 24 horas seguidas em um único dispositivo.
                  </p>
                </li>
                <li className="py-3 space-y-0.5">
                  <p className="font-medium text-slate-900 dark:text-slate-100">
                    02. Novo token a cada 5 horas
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Depois de gerar, aguarde 5 horas para liberar um novo token neste aparelho.
                  </p>
                </li>
                <li className="py-3 last:pb-0 space-y-0.5">
                  <p className="font-medium text-slate-900 dark:text-slate-100">
                    03. Leve e funcional offline
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    O site fica salvo no navegador e funciona mesmo sem ligação à internet.
                  </p>
                </li>
              </ol>
            </div>

            <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Suporte para compras
                </p>
                <p className="text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {SUPPORT_PHONE}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopySupportPhone}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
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
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>
          </aside>
        </section>

        {/* Section 2: Pricing Table */}
        <section id="planos" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div className="space-y-1">
              <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
                Tabela de Preços
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Adquira tokens de longa duração sem precisar aguardar o intervalo de 5 horas.
              </p>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Atendimento: {SUPPORT_PHONE}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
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
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] py-5">
        <div className="max-w-5xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>Gerador de Tokens · 1 dispositivo · Novo token a cada 5h · Offline</span>
          <span className="tabular-nums">Suporte: {SUPPORT_PHONE}</span>
        </div>
      </footer>

      <OfflineIndicator />
    </div>
  );
}
