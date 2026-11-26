import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../lib/api";
import {
  DEFAULT_SOUND_CHANNEL,
  SOUND_OPTIONS,
  getPreferredSoundChannel,
  openCustomSoundSettings,
  registerForPushNotifications,
  saveAlertSoundPreference,
  type NotificationChannelId,
  type SoundOption,
} from "../lib/notifications";
import { colors, fontSize, spacing } from "../lib/theme";

/** Lets the user choose, preview, and test important-email notification sounds. */
export function AlertSoundSection() {
  const [selectedId, setSelectedId] =
    useState<NotificationChannelId>(DEFAULT_SOUND_CHANNEL);
  const [savingId, setSavingId] = useState<NotificationChannelId | null>(null);
  const [previewingId, setPreviewingId] =
    useState<NotificationChannelId | null>(null);
  const [testing, setTesting] = useState(false);

  const previewPlayer = useAudioPlayer(null, { updateInterval: 200 });
  const playerStatus = useAudioPlayerStatus(previewPlayer);

  useEffect(() => {
    let active = true;
    (async () => {
      const local = await getPreferredSoundChannel();
      if (active) setSelectedId(local);

      try {
        const res = await api<{ channelId: string }>("/devices/sound");
        if (active && res.channelId && res.channelId !== "default") {
          const valid = SOUND_OPTIONS.some((o) => o.id === res.channelId);
          if (valid) setSelectedId(res.channelId as NotificationChannelId);
        }
      } catch {
        // Keep local preference if offline.
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (previewingId && !playerStatus.playing && playerStatus.currentTime > 0) {
      setPreviewingId(null);
    }
  }, [previewingId, playerStatus.playing, playerStatus.currentTime]);

  const handlePreview = async (option: SoundOption) => {
    if (!option.asset) return;

    if (previewingId === option.id && playerStatus.playing) {
      previewPlayer.pause();
      setPreviewingId(null);
      return;
    }

    try {
      setPreviewingId(option.id);
      previewPlayer.replace(option.asset);
      await previewPlayer.seekTo(0);
      previewPlayer.play();
    } catch {
      setPreviewingId(null);
      Alert.alert(
        "Preview unavailable",
        "Could not play audio preview on this device.",
      );
    }
  };

  const handleSelect = async (option: SoundOption) => {
    const previous = selectedId;
    setSelectedId(option.id);
    setSavingId(option.id);

    try {
      const res = await saveAlertSoundPreference(option.id);
      if (res.updated === 0) {
        await registerForPushNotifications();
      }
    } catch (err: any) {
      setSelectedId(previous);
      Alert.alert("Could not save sound", err?.message ?? "Please try again.");
    } finally {
      setSavingId(null);
    }
  };

  const handleOpenCustomSettings = async () => {
    try {
      await openCustomSoundSettings();
    } catch (err: any) {
      Alert.alert(
        "Unable to open settings",
        err?.message ?? "Open Android Settings > Apps > InboxZero > Notifications.",
      );
    }
  };

  const handleSendTest = async () => {
    setTesting(true);
    try {
      let res = await api<{ sent: number }>("/notifications/test", {
        method: "POST",
      });
      if (res.sent === 0) {
        await registerForPushNotifications();
        res = await api<{ sent: number }>("/notifications/test", {
          method: "POST",
        });
      }

      if (res.sent > 0) {
        const current = SOUND_OPTIONS.find((o) => o.id === selectedId);
        Alert.alert(
          "Test notification sent",
          `Sent using "${current?.name ?? selectedId}". Built-in chimes play in the installed InboxZero APK build.`,
        );
      } else {
        Alert.alert(
          "No registered device",
          "Could not register push notifications on this device. Make sure notifications are enabled.",
        );
      }
    } catch (err: any) {
      Alert.alert("Test failed", err?.message ?? "Could not send test notification.");
    } finally {
      setTesting(false);
    }
  };

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Notification Sound</Text>
      <Text style={styles.sectionSubtitle}>
        Distinct alert tones for important mail — clear without feeling like a ringtone.
      </Text>

      <View style={styles.list}>
        {SOUND_OPTIONS.map((option) => {
          const isSelected = selectedId === option.id;
          const isSaving = savingId === option.id;
          const isPlaying = previewingId === option.id && playerStatus.playing;

          return (
            <TouchableOpacity
              key={option.id}
              style={[styles.optionCard, isSelected && styles.optionCardSelected]}
              onPress={() => handleSelect(option)}
              activeOpacity={0.75}
            >
              <View style={styles.optionMain}>
                <View style={[styles.radio, isSelected && styles.radioSelected]}>
                  {isSelected && <View style={styles.radioDot} />}
                </View>

                <View style={styles.optionTextWrap}>
                  <View style={styles.optionTitleRow}>
                    <Text style={styles.optionName}>{option.name}</Text>
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{option.badge}</Text>
                    </View>
                  </View>
                  <Text style={styles.optionDesc}>{option.description}</Text>
                </View>
              </View>

              {isSaving ? (
                <ActivityIndicator color={colors.accentText} size="small" />
              ) : option.asset ? (
                <TouchableOpacity
                  style={[styles.previewBtn, isPlaying && styles.previewBtnActive]}
                  onPress={() => handlePreview(option)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons
                    name={isPlaying ? "stop" : "play"}
                    size={12}
                    color={isPlaying ? "#ffffff" : colors.accentText}
                    style={{ marginRight: 4 }}
                  />
                  <Text
                    style={[
                      styles.previewText,
                      isPlaying && styles.previewTextActive,
                    ]}
                  >
                    {isPlaying ? "Stop" : "Play"}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </View>

      {selectedId === "inboxzero_custom" && (
        <View style={styles.guideBox}>
          <Text style={styles.guideTitle}>How to add your own device sound</Text>
          <Text style={styles.guideStep}>
            1. Tap Open Phone Sound Settings below.
          </Text>
          <Text style={styles.guideStep}>
            2. If Android opens App Notifications, tap Important Alerts - Custom Sound, then tap Sound.
          </Text>
          <Text style={styles.guideStep}>
            3. Pick any phone tone, or choose My Sounds / + to select a custom .mp3 or .wav file.
          </Text>

          <TouchableOpacity
            style={styles.customBtn}
            onPress={handleOpenCustomSettings}
          >
            <Ionicons
              name="volume-high-outline"
              size={18}
              color={colors.accentText}
              style={{ marginRight: spacing.sm }}
            />
            <Text style={styles.customBtnText}>Open Phone Sound Settings</Text>
          </TouchableOpacity>
        </View>
      )}

      <TouchableOpacity
        style={styles.testBtn}
        onPress={handleSendTest}
        disabled={testing}
      >
        {testing ? (
          <ActivityIndicator color={colors.accentText} size="small" />
        ) : (
          <View style={styles.testBtnInner}>
            <Ionicons
              name="notifications-outline"
              size={18}
              color={colors.text}
              style={{ marginRight: spacing.sm }}
            />
            <Text style={styles.testBtnText}>Send Test Notification</Text>
          </View>
        )}
      </TouchableOpacity>

      <Text style={styles.apkNote}>
        Bundled chimes and custom channel sounds require installing the updated InboxZero APK build.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: spacing.xl,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "700",
  },
  sectionSubtitle: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  list: {
    gap: spacing.sm,
  },
  optionCard: {
    backgroundColor: colors.card,
    borderRadius: 10,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  optionCardSelected: {
    borderColor: colors.accentText,
  },
  optionMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    marginRight: spacing.sm,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.textMuted,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.md,
  },
  radioSelected: {
    borderColor: colors.accentText,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.accentText,
  },
  optionTextWrap: {
    flex: 1,
  },
  optionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  optionName: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "600",
  },
  badge: {
    backgroundColor: colors.bg,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeText: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontWeight: "600",
  },
  optionDesc: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    marginTop: 2,
  },
  previewBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 8,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.xs + 3,
  },
  previewBtnActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  previewText: {
    color: colors.accentText,
    fontSize: fontSize.xs,
    fontWeight: "600",
  },
  previewTextActive: {
    color: "#ffffff",
  },
  guideBox: {
    backgroundColor: colors.card,
    borderRadius: 10,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.accentText,
    marginTop: spacing.sm,
  },
  guideTitle: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "700",
    marginBottom: spacing.xs,
  },
  guideStep: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    lineHeight: 20,
  },
  customBtn: {
    flexDirection: "row",
    marginTop: spacing.md,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 8,
    padding: spacing.sm + 4,
    alignItems: "center",
    justifyContent: "center",
  },
  customBtnText: {
    color: colors.accentText,
    fontSize: fontSize.sm,
    fontWeight: "600",
  },
  testBtn: {
    marginTop: spacing.md,
    backgroundColor: colors.card,
    borderRadius: 10,
    padding: spacing.md,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  testBtnInner: {
    flexDirection: "row",
    alignItems: "center",
  },
  testBtnText: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "600",
  },
  apkNote: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    marginTop: spacing.sm,
    textAlign: "center",
  },
});
