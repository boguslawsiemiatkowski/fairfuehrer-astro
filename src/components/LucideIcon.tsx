// src/components/LucideIcon.tsx
// Rendert ein Lucide-Icon anhand seines Namens (kebab-case oder PascalCase).
// Kann in .astro-Komponenten ohne `client:*` statisch auf dem Server gerendert werden (0 KB JS).

import {
  AudioLines,
  BadgeCheck,
  Binoculars,
  BookText,
  Compass,
  Euro,
  FileText,
  Globe,
  Heart,
  Images,
  Leaf,
  Link as LinkIcon,
  List,
  MapPin,
  Mic,
  Phone,
  Route,
  Search,
  Send,
  Shield,
  Smartphone,
  Sparkles,
  Users,
  type LucideIcon as LucideIconType,
} from "lucide-react";

const ICON_MAP: Record<string, LucideIconType> = {
  binoculars: Binoculars,
  send: Send,
  search: Search,
  "map-pin": MapPin,
  leaf: Leaf,
  users: Users,
  heart: Heart,
  "audio-lines": AudioLines,
  mic: Mic,
  images: Images,
  "badge-check": BadgeCheck,
  compass: Compass,
  shield: Shield,
  euro: Euro,
  list: List,
  route: Route,
  "book-text": BookText,
  "file-text": FileText,
  globe: Globe,
  smartphone: Smartphone,
  link: LinkIcon,
  phone: Phone,
};

function toKebab(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/\s+/g, "-")
    .toLowerCase();
}

export interface LucideIconProps {
  name?: string;
  size?: number;
  strokeWidth?: number;
  color?: string;
  className?: string;
  "aria-hidden"?: boolean;
}

export default function LucideIcon({
  name,
  size = 24,
  strokeWidth = 1.75,
  color,
  className,
  "aria-hidden": ariaHidden = true,
}: LucideIconProps) {
  const Icon = (name && ICON_MAP[toKebab(name)]) || Sparkles;
  return (
    <Icon
      size={size}
      strokeWidth={strokeWidth}
      color={color}
      className={className}
      aria-hidden={ariaHidden}
    />
  );
}
