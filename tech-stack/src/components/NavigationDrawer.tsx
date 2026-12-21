"use client";

import { BarChart3, History, Users, X } from "lucide-react";

export type DrawerTab = "results" | "participants" | "history";

interface NavigationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  hasVoted: boolean;
  isAnonymous?: boolean;
  activeView: "compare" | DrawerTab;
  onSelectTab: (tab: DrawerTab) => void;
}

export function NavigationDrawer({
  isOpen,
  onClose,
  hasVoted,
  isAnonymous = false,
  activeView,
  onSelectTab,
}: NavigationDrawerProps) {
  if (!isOpen) return null;

  // Strictly hide "Results" with zero hints before the user casts their vote
  const items: Array<{
    id: DrawerTab;
    label: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    ...(hasVoted
      ? [
          {
            id: "results" as const,
            label: "Results",
            subtitle: isAnonymous ? "Live audience score" : "Live graph & PDF export",
            icon: BarChart3,
          },
        ]
      : []),
    ...(!isAnonymous
      ? [
          {
            id: "participants" as const,
            label: "Participants",
            subtitle: "Voted vs. not voted",
            icon: Users,
          },
        ]
      : []),
    {
      id: "history",
      label: "History",
      subtitle: "All live tests & links",
      icon: History,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex bg-[#141413]/30 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-[290px] max-w-[82vw] flex-col border-r border-[#e7e5e0] bg-[#faf9f6] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e7e5e0] pb-4">
          <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#6e6d68]">
            Menu
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#e7e5e0] bg-white text-[#141413] transition hover:bg-[#f3f1ec]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="mt-5 space-y-2">
          {items.map((item) => {
            const Icon = item.icon;
            const isCurrent = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  onClose();
                }}
                className={`flex w-full items-center gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition ${
                  isCurrent
                    ? "border-[#ff5a1f] bg-[#fff2ec] text-[#141413]"
                    : "border-[#e7e5e0] bg-white text-[#141413] hover:border-[#d4d0c7]"
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isCurrent
                      ? "bg-[#ff5a1f] text-white"
                      : "bg-[#f3f1ec] text-[#141413]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-[15px] font-semibold tracking-[-0.01em]">
                    {item.label}
                  </span>
                  <span className="block text-xs text-[#6e6d68]">
                    {item.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>
      </aside>
    </div>
  );
}

