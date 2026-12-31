import {
  LayoutDashboard, ShoppingBag, Store, UserRound, Wallet, Settings2, Settings,
  ChevronLeft, ChevronRight, LogOut, Shield, UserCircle, Repeat, Bike, ShoppingCart,
} from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { cn } from '@/lib/utils';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';

interface AdminSidebarProps {
  activeSection: string;
  onSectionChange: (section: string) => void;
  pendingTickets?: number;
  pendingWithdrawals?: number;
  mobileOpen?: boolean;
  onMobileOpenChange?: (open: boolean) => void;
}

/**
 * Bare-essentials nav. Stores deliver their own orders, so driver sections are hidden
 * (their screens still exist and open from direct links).
 * Each section maps to a default sub-tab (rendered in the page header).
 */
export const NAV_SECTIONS = [
  {
    id: 'dashboard',
    label: 'Πίνακας',
    icon: LayoutDashboard,
    accent: 'text-info',
    accentBg: 'bg-info/10',
    defaultTab: 'overview',
    tabs: [
      { id: 'overview', label: 'Ζωντανή λειτουργία' },
      { id: 'analytics', label: 'Αναλυτικά' },
      { id: 'alerts', label: 'Προβλήματα' },
    ],
  },
  {
    id: 'orders',
    label: 'Παραγγελίες',
    icon: ShoppingBag,
    accent: 'text-primary',
    accentBg: 'bg-primary/10',
    defaultTab: 'orders',
    tabs: [
      { id: 'orders', label: 'Ροή παραγγελιών' },
      { id: 'orders_table', label: 'Πίνακας' },
    ],
  },
  {
    id: 'stores',
    label: 'Καταστήματα',
    icon: Store,
    accent: 'text-warning',
    accentBg: 'bg-warning/10',
    defaultTab: 'stores',
    tabs: [
      { id: 'stores', label: 'Καταστήματα' },
      { id: 'new_dishes', label: 'Νέα πιάτα' },
      { id: 'store_applications', label: 'Αιτήσεις' },
      { id: 'store_registry', label: 'Μητρώο' },
      { id: 'platform_mode', label: 'Παράδοση & ETA' },
      { id: 'store_photos', label: 'Φωτογραφίες' },
      { id: 'promotions', label: 'Διαφημίσεις' },
      { id: 'reviews', label: 'Κριτικές' },
    ],
  },
  {
    id: 'customers',
    label: 'Πελάτες',
    icon: UserRound,
    accent: 'text-primary',
    accentBg: 'bg-primary/10',
    defaultTab: 'live_chat',
    tabs: [
      { id: 'live_chat', label: 'Live chat' },
      { id: 'customer_registry', label: 'Μητρώο' },
      { id: 'customer_feedback', label: 'Σχόλια' },
    ],
  },
  {
    id: 'money',
    label: 'Οικονομικά',
    icon: Wallet,
    accent: 'text-success',
    accentBg: 'bg-success/10',
    defaultTab: 'finance_overview',
    tabs: [
      { id: 'finance_overview', label: 'Σύνοψη' },
      { id: 'store_payables', label: 'Πληρωμές καταστημάτων' },
      { id: 'stripe_payments', label: 'Stripe' },
      { id: 'timologio', label: 'e-timologio' },
      { id: 'epsilon_invoicing', label: 'Epsilon Τιμολόγηση' },
      { id: 'refunds', label: 'Επιστροφές' },
      { id: 'promo_codes', label: 'Κωδικοί έκπτωσης' },
      { id: 'pricing', label: 'Τιμολόγηση' },
    ],
  },
  {
    id: 'settings',
    label: 'Ρυθμίσεις',
    icon: Settings2,
    accent: 'text-muted-foreground',
    accentBg: 'bg-muted',
    defaultTab: 'settings_home',
    tabs: [
      { id: 'settings_home', label: 'Γενικά' },
      { id: 'users', label: 'Χρήστες' },
      { id: 'client_events', label: 'Συμβάντα εφαρμογής' },
      { id: 'app_health', label: 'Υγεία εφαρμογών' },
      { id: 'admin_perms', label: 'Δικαιώματα' },
      { id: 'support_roles', label: 'Support' },
      { id: 'announcements', label: 'Ανακοινώσεις' },
      { id: 'audit', label: 'Ιστορικό ενεργειών' },
      { id: 'feature_flags', label: 'Διακόπτες' },
      { id: 'loyalty', label: 'Πόντοι / Loyalty' },
      { id: 'aade_compliance', label: 'ΑΑΔΕ / myDATA' },
    ],
  },
] as const;

export function findParentSection(tabId: string): string {
  for (const sec of NAV_SECTIONS) {
    if (sec.tabs.some(t => t.id === tabId)) return sec.id;
  }
  return 'dashboard';
}
export function getTabsForSection(sectionId: string) {
  return NAV_SECTIONS.find(s => s.id === sectionId)?.tabs ?? [];
}


export function findParentSection(tabId: string): string {
  for (const section of NAV_SECTIONS) {
    if (section.id === tabId) return section.id;
    if (section.tabs?.some((tab) => tab.id === tabId)) return section.id;
  }
  return 'dashboard';
}

export function getTabsForSection(sectionId: string) {
  return NAV_SECTIONS.find((s) => s.id === sectionId)?.tabs ?? [];
}

function SidebarBody({
  activeSection, onSectionChange, pendingTickets = 0,
  collapsed, setCollapsed, isMobile,
}: {
  activeSection: string;
  onSectionChange: (s: string) => void;
  pendingTickets?: number;
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
  isMobile: boolean;
}) {
  const activeParent = findParentSection(activeSection);
  // Customer chats waiting for a reply → red badge on «Πελάτες».
  const { data: waitingChats = 0 } = useQuery({
    queryKey: ['admin-waiting-chats'],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { count } = await (supabase as any)
        .from('live_chat_conversations')
        .select('participant_id', { count: 'exact', head: true })
        .eq('needs_reply', true)
        .or('session_status.is.null,session_status.neq.closed');
      return count ?? 0;
    },
  });

  return (
    <>
      {/* Brand — Fresh2GO wordmark */}
      <div className="h-16 flex items-center px-4 border-b border-border shrink-0 bg-gradient-to-b from-card to-muted/20">
<Logo size={36} withWordmark />
        {!collapsed && (
          <div className="ml-1 overflow-hidden">
            <p className="text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground truncate leading-tight font-semibold mt-0.5">Κέντρο ελέγχου</p>
          </div>
        )}
      </div>

      {/* Nav */}
      <ScrollArea className="flex-1 py-3">
        <nav className="px-2 space-y-1">
          {NAV_SECTIONS.map((sec, i) => {
            const isActive = activeParent === sec.id;
            const badgeCount = sec.id === 'money' ? pendingTickets : sec.id === 'customers' ? waitingChats : 0;
            const showBadge = badgeCount > 0;
            const sectionLabel =
              i === 0 ? 'Πλοήγηση'
              : sec.id === 'stores' ? 'Λειτουργία'
              : sec.id === 'money' ? 'Οικονομικά'
              : null;
            return (
              <div key={sec.id}>
                {sectionLabel && !collapsed && (
                  <p className="px-3 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/70">
                    {sectionLabel}
                  </p>
                )}
                <button
                  onClick={() => onSectionChange(sec.defaultTab)}
                  title={collapsed ? sec.label : undefined}
                  className={cn(
                    'group relative w-full flex items-center gap-3 rounded-xl transition-all',
                    collapsed ? 'h-10 px-2 justify-center' : 'h-11 px-3',
                    isActive
                      ? 'bg-primary/10 border border-primary/25 text-foreground'
                      : 'border border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                  )}
                >
                  {isActive && !collapsed && (
                    <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-full bg-primary shadow-primary" />
                  )}
                  <span
                    className={cn(
                      'h-8 w-8 rounded-lg flex items-center justify-center shrink-0 transition-colors',
                      isActive ? 'bg-primary text-primary-foreground shadow-primary' : 'bg-transparent group-hover:bg-muted',
                    )}
                  >
                    <sec.icon className={cn('h-4 w-4')} strokeWidth={isActive ? 2.25 : 2} />
                  </span>
                  {!collapsed && (
                    <>
                      <span className={cn(
                        'flex-1 text-left text-[13px] truncate',
                        isActive ? 'text-foreground font-semibold' : 'font-medium',
                      )}>
                        {sec.label}
                      </span>
                      {showBadge && (
                        <Badge variant="destructive" className="h-5 min-w-[20px] px-1.5 text-[10px]">
                          {badgeCount}
                        </Badge>
                      )}
                    </>
                  )}
                  {collapsed && showBadge && (
                    <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-destructive" />
                  )}
                </button>
              </div>
            );
          })}
        </nav>
      </ScrollArea>

      {/* Footer */}
      <div className="border-t border-border p-2 shrink-0 space-y-1">
        <div className={cn(
          'flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-muted/60 transition-colors cursor-pointer',
          collapsed && 'justify-center px-1',
        )}>
          <div className="h-8 w-8 rounded-full bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center shrink-0 ring-2 ring-primary/20">
            <UserCircle className="h-4 w-4 text-primary-foreground" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-[11.5px] font-semibold truncate">Διαχειριστής</p>
              <p className="text-[10px] text-muted-foreground truncate">Super Admin</p>
            </div>
          )}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost" size="sm"
              className={cn('w-full gap-2', collapsed ? 'justify-center px-0' : 'justify-start')}
              title={collapsed ? 'Εναλλαγή προβολής' : undefined}
            >
              <Repeat className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="text-xs">Εναλλαγή προβολής</span>}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top" className="w-56">
            <DropdownMenuLabel className="text-xs">Άνοιξε ως</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => { window.location.href = '/admin'; }}>
              <Shield className="h-4 w-4 mr-2" /> Admin
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => { window.location.href = '/driver'; }}>
              <Bike className="h-4 w-4 mr-2" /> Οδηγός
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => { window.location.href = '/'; }}>
              <ShoppingCart className="h-4 w-4 mr-2" /> Πελάτης
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          variant="ghost" size="sm"
          className={cn('w-full gap-2', collapsed ? 'justify-center px-0' : 'justify-start')}
          onClick={() => { window.location.href = '/profile'; }}
        >
          <UserCircle className="h-4 w-4 shrink-0" />
          {!collapsed && <span className="text-xs">Το προφίλ μου</span>}
        </Button>
        {!isMobile && (
          <Button
            variant="ghost" size="sm"
            className="w-full justify-center"
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </Button>
        )}
      </div>
    </>
  );
}

export default function AdminSidebar({
  activeSection, onSectionChange, pendingTickets,
  mobileOpen, onMobileOpenChange,
}: AdminSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  if (typeof mobileOpen === 'boolean' && onMobileOpenChange) {
    return (
      <Sheet open={mobileOpen} onOpenChange={onMobileOpenChange}>
        <SheetContent side="left" className="p-0 w-[260px]">
          <div className="h-full flex flex-col bg-card">
            <SidebarBody
              activeSection={activeSection}
              onSectionChange={(s) => { onSectionChange(s); onMobileOpenChange(false); }}
              pendingTickets={pendingTickets}
              collapsed={false}
              setCollapsed={() => {}}
              isMobile
            />
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <aside
      className={cn(
        'h-screen sticky top-0 bg-card border-r border-border flex flex-col transition-all duration-300 z-30',
        collapsed ? 'w-[72px]' : 'w-[224px]',
      )}
    >
      <SidebarBody
        activeSection={activeSection}
        onSectionChange={onSectionChange}
        pendingTickets={pendingTickets}
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        isMobile={false}
      />
    </aside>
  );
}
