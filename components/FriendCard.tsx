"use client";

import { Avatar, Button } from "./ui";
import type { Profile } from "@/lib/types";

/** True when the profile was seen within the last 5 minutes. */
export function isOnline(lastSeenAt: string | null): boolean {
  if (!lastSeenAt) return false;
  return Date.now() - new Date(lastSeenAt).getTime() < 5 * 60 * 1000;
}

export default function FriendCard({
  profile,
  online,
  onMessage,
  onRemove,
}: {
  profile: Profile;
  online: boolean;
  onMessage: () => void;
  onRemove?: () => void;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-gold/20 bg-panel p-4">
      <div className="relative">
        <Avatar
          src={profile.avatar_url}
          emoji={profile.avatar_emoji}
          name={profile.username}
          size="lg"
        />
        <span
          title={online ? "Online" : "Offline"}
          className={`absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-panel ${
            online ? "bg-emerald-500" : "bg-white/30"
          }`}
        />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-cream">{profile.username}</p>
        {profile.full_name && (
          <p className="truncate text-sm text-muted">{profile.full_name}</p>
        )}
        <p className="text-xs text-muted">{online ? "Online now" : "Offline"}</p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button size="sm" onClick={onMessage}>
          Message
        </Button>
        {onRemove && (
          <Button size="sm" variant="danger" onClick={onRemove}>
            Remove
          </Button>
        )}
      </div>
    </div>
  );
}
