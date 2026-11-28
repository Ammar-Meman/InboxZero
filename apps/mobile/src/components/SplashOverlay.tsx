import React, { useEffect, useRef, useState } from "react";
import { Animated, Image, StyleSheet, Text, View } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { colors, fontSize, spacing } from "../lib/theme";

const LOGO_SRC = require("../../assets/splash-icon.png");
const MIN_SPLASH_MS = 750;

interface Props {
  ready: boolean;
}

/**
 * Branded dark splash overlay that bridges the native OS splash screen
 * cleanly into either LoginScreen or InboxScreen while auth hydrates.
 */
export function SplashOverlay({ ready }: Props) {
  const [done, setDone] = useState(false);
  const [minElapsed, setMinElapsed] = useState(false);
  const [imageReady, setImageReady] = useState(false);

  const opacity = useRef(new Animated.Value(1)).current;
  const markOpacity = useRef(new Animated.Value(0)).current;
  const markScale = useRef(new Animated.Value(0.92)).current;
  const wordOpacity = useRef(new Animated.Value(0)).current;
  const wordShift = useRef(new Animated.Value(8)).current;
  const shimmer = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const timer = setTimeout(() => setMinElapsed(true), MIN_SPLASH_MS);

    Animated.parallel([
      Animated.timing(markOpacity, {
        toValue: 1,
        duration: 320,
        useNativeDriver: true,
      }),
      Animated.spring(markScale, {
        toValue: 1,
        tension: 65,
        friction: 9,
        useNativeDriver: true,
      }),
      Animated.timing(wordOpacity, {
        toValue: 1,
        duration: 380,
        delay: 120,
        useNativeDriver: true,
      }),
      Animated.timing(wordShift, {
        toValue: 0,
        duration: 380,
        delay: 120,
        useNativeDriver: true,
      }),
    ]).start();

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, {
          toValue: 1,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.timing(shimmer, {
          toValue: 0.35,
          duration: 650,
          useNativeDriver: true,
        }),
      ]),
    );
    pulse.start();

    return () => {
      clearTimeout(timer);
      pulse.stop();
    };
  }, [markOpacity, markScale, wordOpacity, wordShift, shimmer]);

  // Hide native splash once our React overlay image renders (with a 600ms safety fallback).
  useEffect(() => {
    if (imageReady) {
      SplashScreen.hideAsync().catch(() => undefined);
      return;
    }
    const fallback = setTimeout(() => {
      SplashScreen.hideAsync().catch(() => undefined);
    }, 600);
    return () => clearTimeout(fallback);
  }, [imageReady]);

  // Fade out smoothly once both auth check and brief entrance animation finish.
  useEffect(() => {
    if (!ready || !minElapsed || done) return;

    Animated.timing(opacity, {
      toValue: 0,
      duration: 280,
      useNativeDriver: true,
    }).start(() => setDone(true));
  }, [ready, minElapsed, done, opacity]);

  if (done) return null;

  return (
    <Animated.View style={[styles.overlay, { opacity }]} pointerEvents="auto">
      <View style={styles.center}>
        <Animated.View
          style={{
            opacity: markOpacity,
            transform: [{ scale: markScale }],
          }}
        >
          <Image
            source={LOGO_SRC}
            style={styles.logo}
            resizeMode="contain"
            onLoad={() => setImageReady(true)}
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.wordBlock,
            { opacity: wordOpacity, transform: [{ translateY: wordShift }] },
          ]}
        >
          <Text style={styles.wordmark}>InboxZero</Text>
          <Text style={styles.tagline}>Focused mail. Zero noise.</Text>
        </Animated.View>
      </View>

      <View style={styles.footer}>
        <Animated.View style={[styles.progressBar, { opacity: shimmer }]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
    justifyContent: "space-between",
    alignItems: "center",
    zIndex: 50,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: spacing.xl,
  },
  logo: {
    width: 112,
    height: 112,
    marginBottom: spacing.md + 4,
  },
  wordBlock: {
    alignItems: "center",
  },
  wordmark: {
    color: colors.text,
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  tagline: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    marginTop: spacing.xs + 2,
    letterSpacing: 0.2,
  },
  footer: {
    paddingBottom: 56,
    alignItems: "center",
  },
  progressBar: {
    width: 44,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.accentText,
  },
});
