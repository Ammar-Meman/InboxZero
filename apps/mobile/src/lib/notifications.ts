import { useEffect, useRef } from "react";
import { Linking, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import * as IntentLauncher from "expo-intent-launcher";
import * as Application from "expo-application";
import Constants from "expo-constants";
import { api } from "./api";

export type NotificationChannelId =
  | "inboxzero_chime"
  | "inboxzero_pulse"
  | "inboxzero_cascade"
  | "inboxzero_custom"
  | "default";

export interface SoundOption {
  id: NotificationChannelId;
  name: string;
  description: string;
  badge: string;
  channelName: string;
  soundFile: string | null;
  asset?: number;
  isCustom?: boolean;
}

export const DEFAULT_SOUND_CHANNEL: NotificationChannelId = "inboxzero_chime";
const SOUND_PREF_KEY = "inboxzero_notif_channel";
const PUSH_TOKEN_KEY = "inboxzero_push_token";

export const SOUND_OPTIONS: readonly SoundOption[] = [
  {
    id: "inboxzero_chime",
    name: "Crystal Chime",
    description: "Warm two-note bell chime — calm yet unmistakable",
    badge: "1.6s",
    channelName: "Important Alerts - Crystal Chime",
    soundFile: "inboxzero_chime.wav",
    asset: require("../../assets/sounds/inboxzero_chime.wav"),
  },
  {
    id: "inboxzero_pulse",
    name: "Dual Pulse",
    description: "Crisp double-pulse sonar ping - cuts through noise",
    badge: "1.8s",
    channelName: "Important Alerts - Dual Pulse",
    soundFile: "inboxzero_pulse.wav",
    asset: require("../../assets/sounds/inboxzero_pulse.wav"),
  },
  {
    id: "inboxzero_cascade",
    name: "Warm Cascade",
    description: "Soft ascending three-note marimba shimmer",
    badge: "2.0s",
    channelName: "Important Alerts - Warm Cascade",
    soundFile: "inboxzero_cascade.wav",
    asset: require("../../assets/sounds/inboxzero_cascade.wav"),
  },
  {
    id: "inboxzero_custom",
    name: "Custom Phone Sound",
    description: "Pick any audio file or ringtone saved on your phone",
    badge: "Custom",
    channelName: "Important Alerts - Custom Sound",
    soundFile: null,
    isCustom: true,
  },
  {
    id: "default",
    name: "System Default",
    description: "Uses your phone's standard notification tone",
    badge: "OS",
    channelName: "InboxZero Alerts",
    soundFile: null,
  },
];

const VALID_CHANNEL_SET = new Set<string>(SOUND_OPTIONS.map((o) => o.id));

// Show notifications even when the app is in the foreground.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/** Returns the user's saved Android notification channel preference. */
export async function getPreferredSoundChannel(): Promise<NotificationChannelId> {
  const stored = await SecureStore.getItemAsync(SOUND_PREF_KEY);
  if (stored && VALID_CHANNEL_SET.has(stored)) {
    return stored as NotificationChannelId;
  }
  return DEFAULT_SOUND_CHANNEL;
}

/** Ensures every notification channel option exists on Android with MAX importance. */
export async function ensureNotificationChannels(): Promise<void> {
  if (Platform.OS !== "android") return;

  for (const option of SOUND_OPTIONS) {
    try {
      const existing = await Notifications.getNotificationChannelAsync(option.id);
      if (existing) continue;

      const baseConfig: Notifications.NotificationChannelInput = {
        name: option.channelName,
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 200, 250],
        lightColor: "#4ade80",
      };

      // Only pass sound + explicit non-null audioAttributes for bundled custom sounds.
      // Omitting sound for OS-default / custom-picker channels keeps Android's default AudioAttributes
      // intact and avoids a NullPointerException inside NotificationChannel.setSound on ColorOS/OxygenOS.
      if (option.soundFile) {
        baseConfig.sound = option.soundFile;
        baseConfig.audioAttributes = {
          usage: Notifications.AndroidAudioUsage.NOTIFICATION,
          contentType: Notifications.AndroidAudioContentType.SONIFICATION,
          flags: {
            enforceAudibility: false,
            requestHardwareAudioVideoSynchronization: false,
          },
        };
      }

      await Notifications.setNotificationChannelAsync(option.id, baseConfig);
    } catch (err) {
      console.warn(`Channel setup skipped for ${option.id}:`, err);
    }
  }
}

/** Persists a new alert sound channel locally and syncs it to the backend. */
export async function saveAlertSoundPreference(
  channelId: NotificationChannelId,
): Promise<{ updated: number }> {
  await ensureNotificationChannels();
  await SecureStore.setItemAsync(SOUND_PREF_KEY, channelId);
  const expoPushToken = await SecureStore.getItemAsync(PUSH_TOKEN_KEY);

  return api<{ channelId: string; updated: number }>("/devices/sound", {
    method: "PATCH",
    body: {
      channelId,
      ...(expoPushToken ? { expoPushToken } : {}),
    },
  });
}

/**
 * Opens Android's Notification Channel Settings page for `inboxzero_custom`
 * (or App Notification Settings in Expo Go / fallback) so the user can assign
 * any system tone or local .mp3/.wav file from their device.
 */
export async function openCustomSoundSettings(): Promise<void> {
  await ensureNotificationChannels();

  if (Platform.OS !== "android") {
    await Linking.openSettings();
    return;
  }

  const packageName = Application.applicationId || "com.inboxzero.app";
  const isExpoGo = packageName === "host.exp.exponent";

  // In standalone APK builds, try jumping straight to the `inboxzero_custom` channel.
  // Note: Android Settings immediately finishes with Canceled if a scoped/missing channel ID
  // is passed (as in Expo Go) or if a vendor ROM restricts direct channel deep-linking.
  if (!isExpoGo) {
    try {
      const existing = await Notifications.getNotificationChannelAsync("inboxzero_custom");
      const startedAt = Date.now();
      const res = await IntentLauncher.startActivityAsync(
        IntentLauncher.ActivityAction.CHANNEL_NOTIFICATION_SETTINGS,
        {
          extra: {
            "android.provider.extra.APP_PACKAGE": packageName,
            "android.provider.extra.CHANNEL_ID": existing?.id || "inboxzero_custom",
          },
        },
      );
      if (
        Date.now() - startedAt > 400 ||
        res.resultCode !== IntentLauncher.ResultCode.Canceled
      ) {
        return;
      }
    } catch {
      // Fall through to app notification settings.
    }
  }

  try {
    const startedAt = Date.now();
    const res = await IntentLauncher.startActivityAsync(
      IntentLauncher.ActivityAction.APP_NOTIFICATION_SETTINGS,
      {
        extra: {
          "android.provider.extra.APP_PACKAGE": packageName,
        },
      },
    );
    if (
      Date.now() - startedAt > 400 ||
      res.resultCode !== IntentLauncher.ResultCode.Canceled
    ) {
      return;
    }
  } catch {
    // Fall through to general app settings.
  }

  await Linking.openSettings();
}

/** Requests permission, gets the Expo push token, and registers it with the backend. */
export async function registerForPushNotifications(): Promise<string | null> {
  await ensureNotificationChannels();

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;

  if (existing !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== "granted") {
    console.warn("Push permission not granted");
    return null;
  }

  try {
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId;

    const tokenData = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );

    const expoPushToken = tokenData.data;
    const channelId = await getPreferredSoundChannel();
    await SecureStore.setItemAsync(PUSH_TOKEN_KEY, expoPushToken);

    // Register with backend along with the active notification sound channel.
    await api("/devices", {
      method: "POST",
      body: { expoPushToken, platform: Platform.OS, channelId },
    });
    return expoPushToken;
  } catch (err: any) {
    console.warn("Failed to get or register push token:", err?.message || err);
    return null;
  }
}

/**
 * Hook that sets up push notification listeners.
 * Calls onTap when the user taps a notification banner.
 */
export function useNotificationListeners(
  onTap?: (emailId: string) => void,
) {
  const responseListener = useRef<Notifications.EventSubscription | null>(null);

  useEffect(() => {
    // When the user taps a notification.
    responseListener.current =
      Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response.notification.request.content.data as {
          emailId?: string;
        };
        if (data.emailId && onTap) {
          onTap(data.emailId);
        }
      });

    return () => {
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, [onTap]);
}
