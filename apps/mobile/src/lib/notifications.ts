import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { api } from "./api";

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

/** Requests permission, gets the Expo push token, and registers it with the backend. */
export async function registerForPushNotifications(): Promise<string | null> {
  // Android needs a notification channel.
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "InboxZero Alerts",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#4ade80",
    });
  }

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
      Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

    const tokenData = await Notifications.getExpoPushTokenAsync({
      projectId,
    });

    const expoPushToken = tokenData.data;

    // Register with backend.
    await api("/devices", {
      method: "POST",
      body: { expoPushToken, platform: Platform.OS },
    });
    return expoPushToken;
  } catch (err: any) {
    console.warn("Failed to get or register push token:", err?.message || err);
    return null;
  }
}

/**
 * Hook that sets up push notification listeners.
 * Returns a ref to the last notification response (for deep-link navigation).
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

