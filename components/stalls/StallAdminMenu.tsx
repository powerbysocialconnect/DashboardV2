"use client";

import { type ReactNode } from "react";
import Link from "next/link";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown } from "lucide-react";

/**
 * Menus for the stall dashboard: our own panel in place of the browser's select, one component for
 * the row "..." menu, the owner menu and the filter dropdowns. Styled in stall-admin.css (.pc-owner-menu).
 */
export const ADMIN_ICON = { size: 16, strokeWidth: 1.6 } as const;

export function AdminMenu({
  trigger,
  children,
  align = "end",
  side = "bottom",
  label,
  className = "",
}: {
  /** The button that opens the menu (rendered as-is, so it keeps its own classes). */
  trigger: ReactNode;
  children: ReactNode;
  align?: "start" | "end";
  side?: "top" | "bottom";
  /** Names the menu for screen readers. */
  label: string;
  className?: string;
}) {
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger asChild>{trigger}</Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className={`pc-owner-menu ${className}`.trim()} align={align} side={side} sideOffset={6} collisionPadding={12} aria-label={label}>
          {children}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function AdminMenuItem({
  children,
  onSelect,
  danger,
  disabled,
  icon,
  title,
}: {
  children: ReactNode;
  onSelect?: () => void;
  danger?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  /** Tooltip, for example the reason an item is disabled. */
  title?: string;
}) {
  return (
    <Menu.Item
      className={`pc-owner-menu-item${danger ? " is-danger" : ""}`}
      disabled={disabled}
      title={title}
      onSelect={() => onSelect?.()}
    >
      {icon}
      <span>{children}</span>
    </Menu.Item>
  );
}

export function AdminMenuLink({ href, children, icon, external }: { href: string; children: ReactNode; icon?: ReactNode; external?: boolean }) {
  return (
    <Menu.Item className="pc-owner-menu-item" asChild>
      {external ? (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {icon}
          <span>{children}</span>
        </a>
      ) : (
        <Link href={href} prefetch={false}>
          {icon}
          <span>{children}</span>
        </Link>
      )}
    </Menu.Item>
  );
}

export function AdminMenuSeparator() {
  return <Menu.Separator className="pc-owner-menu-sep" />;
}

export interface AdminOption {
  value: string;
  label: string;
}

/** A framed button that opens a list of choices and shows a tick on the chosen one. */
export function AdminDropdown({
  label,
  value,
  options,
  onChange,
  prefix,
  className = "",
  align = "start",
}: {
  /** Names the control for screen readers, for example "Status". */
  label: string;
  value: string;
  options: AdminOption[];
  onChange: (value: string) => void;
  /** Shown before the chosen label on the button, for example "Status". Omit to show only the choice. */
  prefix?: string;
  className?: string;
  /** Which edge of the button the list lines up with. */
  align?: "start" | "end";
}) {
  const current = options.find((o) => o.value === value);
  return (
    <AdminMenu
      label={label}
      align={align}
      trigger={
        <button type="button" className={`pc-owner-select ${className}`.trim()} aria-label={current && current.label !== label ? `${label}: ${current.label}` : label}>
          <span>{prefix && value === options[0]?.value ? prefix : (current?.label ?? prefix ?? label)}</span>
          <ChevronDown {...ADMIN_ICON} size={14} aria-hidden="true" />
        </button>
      }
    >
      {options.map((o) => (
        <Menu.Item
          key={o.value}
          className={`pc-owner-menu-item${o.value === value ? " is-chosen" : ""}`}
          onSelect={() => onChange(o.value)}
        >
          <span>{o.label}</span>
          {o.value === value ? <Check {...ADMIN_ICON} aria-hidden="true" /> : null}
        </Menu.Item>
      ))}
    </AdminMenu>
  );
}
