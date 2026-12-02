import {
  CreditCard,
  ExternalLink,
  KeyRound,
  MessageCircle,
  Moon,
  Phone,
  Sun,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

export type NavSection = 'gerador' | 'planos' | 'suporte';
export type ThemeMode = 'light' | 'dark';

export interface VisitorStats {
  uniqueVisitors: number;
  totalVisits: number;
}

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
  isOnline: boolean;
  visitorStats: VisitorStats | null;
  visitorLoading: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  whatsappChannelUrl: string;
}

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  href: string;
  icon: typeof KeyRound;
}[] = [
  { id: 'gerador', label: 'Gerar Token', href: '#gerador', icon: KeyRound },
  { id: 'planos', label: 'Tabela de Preços', href: '#planos', icon: CreditCard },
  { id: 'suporte', label: 'Suporte', href: '#suporte', icon: Phone },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  theme,
  onChangeTheme,
  isOnline,
  visitorStats,
  visitorLoading,
  mobileOpen,
  onCloseMobile,
  whatsappChannelUrl,
}: SidebarProps) {
  const content = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0F172A] text-slate-900 dark:text-slate-100">
      {/* Brand */}
      <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <a
          href="#gerador"
          onClick={() => {
            onSelectSection('gerador');
            onCloseMobile();
          }}
          className="text-base font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
        >
          Gerador de Tokens
        </a>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Fechar menu"
          className="lg:hidden p-2 -mr-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Ordered Navigation */}
      <nav aria-label="Menu lateral" className="px-3 py-5 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <a
              key={item.id}
              href={item.href}
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile();
              }}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive
                    ? 'text-[#DC2626] dark:text-red-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </a>
          );
        })}

        <a
          href={whatsappChannelUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onCloseMobile}
          className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors whitespace-nowrap shrink-0"
        >
          <span className="inline-flex items-center gap-3">
            <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Canal WhatsApp</span>
          </span>
          <ExternalLink className="w-3.5 h-3.5 opacity-70 shrink-0" aria-hidden="true" />
        </a>
      </nav>

      {/* Visitor Counter */}
      <div className="mx-4 pt-5 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          <Users
            className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0"
            aria-hidden="true"
          />
          <span>Visitantes no site</span>
        </div>

        <p className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums">
          {visitorLoading && !visitorStats
            ? '—'
            : visitorStats
              ? visitorStats.uniqueVisitors.toLocaleString('pt-PT')
              : '0'}
        </p>

        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {visitorStats
            ? `${visitorStats.totalVisits.toLocaleString('pt-PT')} ${
                visitorStats.totalVisits === 1 ? 'acesso' : 'acessos'
              }`
            : 'A contabilizar'}
          {!isOnline && ' · offline'}
        </p>
      </div>

      {/* Theme, PWA Install & Offline Status */}
      <div className="mt-auto p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <div
          role="group"
          aria-label="Escolher tema"
          className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          <button
            type="button"
            onClick={() => onChangeTheme('light')}
            aria-pressed={theme === 'light'}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
            onClick={() => onChangeTheme('dark')}
            aria-pressed={theme === 'dark'}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              theme === 'dark'
                ? 'bg-slate-800 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Moon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Escuro</span>
          </button>
        </div>

        <PWAInstallButton />

        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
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
          <span className="truncate">
            {isOnline ? 'Pronto para uso offline' : 'Modo offline ativo'}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen">
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            onClick={onCloseMobile}
            aria-hidden="true"
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
          />
          <aside className="relative w-72 max-w-[85vw] h-full border-r border-slate-200 dark:border-slate-800 shadow-xl z-10">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
