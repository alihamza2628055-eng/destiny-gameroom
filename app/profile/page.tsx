"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getBrowserSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { getOrCreateDeviceId, registerCurrentDevice } from "@/lib/devices";
import type { Device, Profile } from "@/lib/types";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Spinner,
  Tabs,
  Textarea,
  Toggle,
} from "@/components/ui";

/** 12 text-glyph avatar choices (no images needed). */
const EMOJI_AVATARS = ["♠", "♥", "♦", "♣", "★", "♛", "♚", "♜", "♝", "♞", "♟", "⚜"];

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,20}$/;
const USERNAME_CHANGED_KEY = "dg_username_changed";

type NotifPrefs = {
  announcements: boolean;
  supportReplies: boolean;
  friendRequests: boolean;
};

const DEFAULT_PREFS: NotifPrefs = {
  announcements: true,
  supportReplies: true,
  friendRequests: true,
};

function loadPrefs(): NotifPrefs {
  try {
    const raw = window.localStorage.getItem("dg_notif_prefs");
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<NotifPrefs>) };
  } catch {
    return DEFAULT_PREFS;
  }
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString();
}

export default function ProfilePage() {
  const router = useRouter();
  const [tab, setTab] = useState("profile");
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  // Profile tab state
  const [fullName, setFullName] = useState("");
  const [bio, setBio] = useState("");
  const [username, setUsername] = useState("");
  const [usernameChanged, setUsernameChanged] = useState(false);
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [profileMsg, setProfileMsg] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Avatar tab state
  const [uploading, setUploading] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState("");
  const [avatarError, setAvatarError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  // Settings tab state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
  const [passwordMsg, setPasswordMsg] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [prefs, setPrefs] = useState<NotifPrefs>(DEFAULT_PREFS);
  const [signingOutAll, setSigningOutAll] = useState(false);

  // Devices tab state
  const [devices, setDevices] = useState<Device[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [devicesError, setDevicesError] = useState("");
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const currentDeviceId = getOrCreateDeviceId();

  const loadDevices = useCallback(async () => {
    const supabase = getBrowserSupabase();
    if (!supabase || !userId) return;
    setDevicesLoading(true);
    setDevicesError("");
    const { data, error } = await supabase
      .from("devices")
      .select("*")
      .eq("user_id", userId)
      .order("last_seen_at", { ascending: false, nullsFirst: false });
    if (error) {
      setDevicesError(error.message);
    } else {
      setDevices(data ?? []);
    }
    setDevicesLoading(false);
  }, [userId]);

  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setLoading(false);
      return;
    }
    setPrefs(loadPrefs());
    try {
      setUsernameChanged(
        window.localStorage.getItem(USERNAME_CHANGED_KEY) === "1",
      );
    } catch {
      // localStorage unavailable; username change stays allowed this session.
    }

    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/auth/login");
        return;
      }
      setUserId(user.id);
      setUserEmail(user.email ?? null);
      const { data: prof } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();
      if (prof) {
        setProfile(prof);
        setFullName(prof.full_name ?? "");
        setBio(prof.bio ?? "");
        setUsername(prof.username ?? "");
      }
      setLoading(false);
      // Register this browser as a device on profile load.
      await registerCurrentDevice(supabase, user.id);
    })();
  }, [router]);

  useEffect(() => {
    if (tab === "devices" && userId) void loadDevices();
  }, [tab, userId, loadDevices]);

  if (!isSupabaseConfigured()) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16">
        <Card>
          <h1 className="font-display text-2xl font-bold text-cream">
            Set Supabase environment variables to enable accounts
          </h1>
          <p className="mt-2 text-sm text-muted">
            Profiles are unavailable until the Supabase URL and anon key are
            configured.
          </p>
          <Link href="/" className="mt-4 inline-block text-sm text-gold">
            Back to home
          </Link>
        </Card>
      </main>
    );
  }

  if (loading) {
    return (
      <main className="mx-auto flex max-w-3xl justify-center px-4 py-16">
        <Spinner size={28} />
      </main>
    );
  }

  if (!userId || !profile) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16">
        <Card>
          <EmptyState
            title="Sign in required"
            text="You need to be signed in to view your profile."
            action={
              <Link href="/auth/login">
                <Button>Sign in</Button>
              </Link>
            }
          />
        </Card>
      </main>
    );
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileMsg("");
    const next: Record<string, string> = {};
    if (!fullName.trim()) next.fullName = "Enter your full name.";
    if (bio.length > 500) next.bio = "Bio must be 500 characters or fewer.";
    const usernameTrimmed = username.trim();
    const usernameWillChange = usernameTrimmed !== (profile?.username ?? "");
    if (usernameWillChange) {
      if (usernameChanged) {
        next.username = "Your username can only be changed once.";
      } else if (!USERNAME_PATTERN.test(usernameTrimmed)) {
        next.username =
          "Username must be 3-20 characters, letters, numbers and underscores only.";
      }
    }
    setProfileErrors(next);
    if (Object.keys(next).length > 0) return;

    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const uid = userId;
    if (!uid) return;

    if (usernameWillChange) {
      try {
        const res = await fetch(
          `/api/auth/check-username?username=${encodeURIComponent(usernameTrimmed)}`,
        );
        const data = (await res.json()) as { available?: boolean; error?: string };
        if (!res.ok || !data.available) {
          setProfileErrors((prev) => ({
            ...prev,
            username: data.error ?? "That username is already taken.",
          }));
          return;
        }
      } catch {
        setProfileErrors((prev) => ({
          ...prev,
          username: "Could not check username availability. Try again.",
        }));
        return;
      }
    }

    setSavingProfile(true);
    const update: Partial<Profile> = {
      full_name: fullName.trim(),
      bio: bio.trim() || null,
    };
    if (usernameWillChange) update.username = usernameTrimmed;
    const { data, error } = await supabase
      .from("profiles")
      .update(update)
      .eq("id", uid)
      .select("*")
      .maybeSingle();
    setSavingProfile(false);
    if (error) {
      setProfileMsg(error.message);
      return;
    }
    if (data) setProfile(data);
    if (usernameWillChange) {
      setUsernameChanged(true);
      try {
        window.localStorage.setItem(USERNAME_CHANGED_KEY, "1");
      } catch {
        // Non-fatal; the flag simply does not persist.
      }
    }
    setProfileMsg("Profile saved.");
  }

  async function pickEmoji(emoji: string) {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const uid = userId;
    if (!uid) return;
    setAvatarError("");
    setAvatarMsg("");
    const { data, error } = await supabase
      .from("profiles")
      .update({ avatar_emoji: emoji, avatar_url: null })
      .eq("id", uid)
      .select("*")
      .maybeSingle();
    if (error) {
      setAvatarError(error.message);
      return;
    }
    if (data) setProfile(data);
    setAvatarMsg("Avatar updated.");
  }

  async function uploadAvatar(file: File) {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const uid = userId;
    if (!uid) return;
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!["jpg", "jpeg", "png", "webp", "gif"].includes(ext)) {
      setAvatarError("Choose a JPG, PNG, WebP or GIF image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError("Image must be smaller than 5 MB.");
      return;
    }
    setUploading(true);
    setAvatarError("");
    setAvatarMsg("");
    const path = `${userId}/avatar.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true, contentType: file.type });
    if (uploadError) {
      setAvatarError(uploadError.message);
      setUploading(false);
      return;
    }
    const {
      data: { publicUrl },
    } = supabase.storage.from("avatars").getPublicUrl(path);
    const { data, error } = await supabase
      .from("profiles")
      .update({ avatar_url: publicUrl, avatar_emoji: null })
      .eq("id", uid)
      .select("*")
      .maybeSingle();
    setUploading(false);
    if (error) {
      setAvatarError(error.message);
      return;
    }
    if (data) setProfile(data);
    setAvatarMsg("Profile picture updated.");
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordMsg("");
    const next: Record<string, string> = {};
    if (newPassword.length < 8) {
      next.password = "Password must be at least 8 characters.";
    }
    if (confirmPassword !== newPassword) {
      next.confirm = "Passwords do not match.";
    }
    setPasswordErrors(next);
    if (Object.keys(next).length > 0) return;

    const supabase = getBrowserSupabase();
    if (!supabase) return;
    setChangingPassword(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setChangingPassword(false);
    if (error) {
      setPasswordMsg(error.message);
      return;
    }
    setNewPassword("");
    setConfirmPassword("");
    setPasswordMsg("Password changed.");
  }

  function updatePrefs(next: NotifPrefs) {
    setPrefs(next);
    try {
      window.localStorage.setItem("dg_notif_prefs", JSON.stringify(next));
    } catch {
      // Preferences simply do not persist without localStorage.
    }
  }

  async function signOutEverywhere() {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    setSigningOutAll(true);
    await supabase.auth.signOut({ scope: "global" });
    router.push("/");
    router.refresh();
  }

  async function revokeDevice(device: Device) {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const uid = userId;
    if (!uid) return;
    setRevokingId(device.id);
    const { error } = await supabase
      .from("devices")
      .delete()
      .eq("id", device.id)
      .eq("user_id", uid);
    setRevokingId(null);
    if (error) {
      setDevicesError(error.message);
      return;
    }
    setDevices((prev) => prev.filter((d) => d.id !== device.id));
    if (device.device_id === currentDeviceId) {
      // Revoking the device in use signs this session out.
      await supabase.auth.signOut();
      router.push("/");
      router.refresh();
    }
  }

  const roleBadgeVariant =
    profile.role === "customer"
      ? "gold"
      : profile.role === "admin"
        ? "green"
        : "gold";

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <Card className="mb-6">
        <div className="flex items-center gap-4">
          <Avatar
            src={profile.avatar_url}
            emoji={profile.avatar_emoji}
            name={profile.full_name ?? profile.username}
            size="xl"
          />
          <div className="min-w-0">
            <h1 className="truncate font-display text-2xl font-bold text-cream">
              {profile.full_name || profile.username}
            </h1>
            <p className="truncate text-sm text-muted">
              @{profile.username}
              {userEmail ? ` · ${userEmail}` : ""}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge variant={roleBadgeVariant}>{profile.role}</Badge>
              <Badge variant={profile.status === "active" ? "green" : "red"}>
                {profile.status}
              </Badge>
            </div>
          </div>
        </div>
        <p className="mt-4 text-xs text-muted">
          Member since {formatDate(profile.created_at)}
        </p>
      </Card>

      <Tabs
        tabs={[
          { id: "profile", label: "Profile" },
          { id: "avatar", label: "Avatar" },
          { id: "settings", label: "Settings" },
          { id: "devices", label: "Devices" },
        ]}
        active={tab}
        onChange={setTab}
      />

      <div className="mt-6">
        {tab === "profile" && (
          <Card>
            <form onSubmit={saveProfile} className="flex flex-col gap-4" noValidate>
              {profileMsg && (
                <p role="status" className="rounded-lg bg-white/5 px-3 py-2 text-sm text-cream">
                  {profileMsg}
                </p>
              )}
              <Field
                label="Username"
                htmlFor="username"
                error={profileErrors.username}
                hint={
                  usernameChanged
                    ? "You have already used your one username change."
                    : "Your username can only be changed once."
                }
              >
                <Input
                  id="username"
                  value={username}
                  disabled={usernameChanged}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </Field>
              <Field label="Full name" htmlFor="fullName" error={profileErrors.fullName}>
                <Input
                  id="fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </Field>
              <Field label="Bio" htmlFor="bio" error={profileErrors.bio} hint="Up to 500 characters.">
                <Textarea
                  id="bio"
                  value={bio}
                  maxLength={500}
                  onChange={(e) => setBio(e.target.value)}
                />
              </Field>
              <div>
                <Button type="submit" loading={savingProfile}>
                  Save profile
                </Button>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted">Member since</dt>
                  <dd className="text-cream">{formatDate(profile.created_at)}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted">Role</dt>
                  <dd className="text-cream">{profile.role}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted">Status</dt>
                  <dd className="text-cream">{profile.status}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted">Last seen</dt>
                  <dd className="text-cream">{formatDateTime(profile.last_seen_at)}</dd>
                </div>
              </dl>
            </form>
          </Card>
        )}

        {tab === "avatar" && (
          <Card>
            <div className="flex flex-col gap-6">
              <div className="flex items-center gap-4">
                <Avatar
                  src={profile.avatar_url}
                  emoji={profile.avatar_emoji}
                  name={profile.full_name ?? profile.username}
                  size="xl"
                />
                <div>
                  <p className="text-sm text-muted">Current avatar</p>
                  {avatarMsg && (
                    <p role="status" className="text-sm text-emerald-300">{avatarMsg}</p>
                  )}
                  {avatarError && (
                    <p role="alert" className="text-sm text-red-400">{avatarError}</p>
                  )}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gold">
                  Upload a profile picture
                </p>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void uploadAvatar(file);
                    e.target.value = "";
                  }}
                />
                <Button
                  variant="outline"
                  loading={uploading}
                  onClick={() => fileRef.current?.click()}
                >
                  Choose image
                </Button>
                <p className="mt-1 text-xs text-muted">
                  JPG, PNG, WebP or GIF, up to 5 MB. Stored in the avatars bucket.
                </p>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gold">
                  Or pick an avatar
                </p>
                <div className="grid grid-cols-6 gap-2">
                  {EMOJI_AVATARS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      aria-label={`Choose avatar ${emoji}`}
                      aria-pressed={profile.avatar_emoji === emoji && !profile.avatar_url}
                      onClick={() => void pickEmoji(emoji)}
                      className={`flex h-12 items-center justify-center rounded-lg border text-2xl transition ${
                        profile.avatar_emoji === emoji && !profile.avatar_url
                          ? "border-gold bg-gold/15"
                          : "border-white/15 bg-charcoal hover:border-gold/50"
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        )}

        {tab === "settings" && (
          <div className="flex flex-col gap-6">
            <Card>
              <h2 className="font-display text-lg font-bold text-cream">Change password</h2>
              <form onSubmit={changePassword} className="mt-4 flex flex-col gap-4" noValidate>
                {passwordMsg && (
                  <p role="status" className="rounded-lg bg-white/5 px-3 py-2 text-sm text-cream">
                    {passwordMsg}
                  </p>
                )}
                <Field label="New password" htmlFor="newPassword" error={passwordErrors.password} hint="At least 8 characters.">
                  <Input
                    id="newPassword"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </Field>
                <Field label="Confirm new password" htmlFor="confirmPassword" error={passwordErrors.confirm}>
                  <Input
                    id="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </Field>
                <div>
                  <Button type="submit" loading={changingPassword}>
                    Change password
                  </Button>
                </div>
              </form>
            </Card>

            <Card>
              <h2 className="font-display text-lg font-bold text-cream">Notifications</h2>
              <p className="mt-1 text-sm text-muted">
                Preferences are saved on this device for now; push delivery will
                be wired up later.
              </p>
              <div className="mt-4 flex flex-col gap-3">
                {(
                  [
                    ["announcements", "Announcements and promotions"],
                    ["supportReplies", "Support replies"],
                    ["friendRequests", "Friend requests"],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className="flex items-center justify-between gap-4">
                    <span className="text-sm text-cream">{label}</span>
                    <Toggle
                      checked={prefs[key]}
                      label={label}
                      onChange={(checked) => updatePrefs({ ...prefs, [key]: checked })}
                    />
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <h2 className="font-display text-lg font-bold text-cream">Sessions</h2>
              <p className="mt-1 text-sm text-muted">
                Sign out on every device, including this one.
              </p>
              <Button
                variant="outline"
                loading={signingOutAll}
                onClick={() => void signOutEverywhere()}
                className="mt-4"
              >
                Sign out everywhere
              </Button>
            </Card>

            <Card>
              <h2 className="font-display text-lg font-bold text-cream">Delete account</h2>
              <p className="mt-1 text-sm text-muted">
                Account deletion is handled by our support team so your data is
                removed correctly. Open a support request and mention that you
                want your account deleted.
              </p>
              <Link href="/support" className="mt-4 inline-block">
                <Button variant="danger">Request account deletion via support</Button>
              </Link>
            </Card>
          </div>
        )}

        {tab === "devices" && (
          <Card>
            <h2 className="font-display text-lg font-bold text-cream">Your devices</h2>
            <p className="mt-1 text-sm text-muted">
              Every browser you sign in from is listed here. Revoke any device
              you no longer recognise.
            </p>
            {devicesError && (
              <p role="alert" className="mt-3 text-sm text-red-400">{devicesError}</p>
            )}
            {devicesLoading ? (
              <div className="flex justify-center py-8">
                <Spinner />
              </div>
            ) : devices.length === 0 ? (
              <EmptyState
                title="No devices yet"
                text="Sign in from a browser and it will appear here."
              />
            ) : (
              <ul className="mt-4 flex flex-col divide-y divide-white/10">
                {devices.map((device) => {
                  const isCurrent = device.device_id === currentDeviceId;
                  return (
                    <li key={device.id} className="flex items-center justify-between gap-4 py-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-cream">
                          <span className="truncate">
                            {device.device_name ?? "Unknown device"}
                          </span>
                          {isCurrent && <Badge variant="gold">This device</Badge>}
                        </p>
                        <p className="text-xs text-muted">
                          {device.platform ?? "Unknown platform"} · Last seen{" "}
                          {formatDateTime(device.last_seen_at)}
                        </p>
                      </div>
                      <Button
                        variant="danger"
                        size="sm"
                        loading={revokingId === device.id}
                        onClick={() => void revokeDevice(device)}
                      >
                        Revoke
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}
      </div>
    </main>
  );
}
