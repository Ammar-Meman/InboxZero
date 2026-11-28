import React, { useEffect } from "react";
import { StatusBar } from "expo-status-bar";
import { View, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { isRunningInExpoGo } from "expo";
import * as SplashScreen from "expo-splash-screen";
import { AuthProvider, useAuth } from "./src/context/AuthContext";
import { LoginScreen } from "./src/screens/LoginScreen";
import { AppNavigator } from "./src/navigation/AppNavigator";
import { SplashOverlay } from "./src/components/SplashOverlay";
import { registerForPushNotifications } from "./src/lib/notifications";
import { colors } from "./src/lib/theme";

// Keep native splash visible until SplashOverlay renders cleanly.
SplashScreen.preventAutoHideAsync().catch(() => undefined);
if (!isRunningInExpoGo()) {
  SplashScreen.setOptions({ duration: 300, fade: true });
}

function Root() {
  const { user, loading } = useAuth();

  // Register for push notifications after login.
  useEffect(() => {
    if (user) {
      registerForPushNotifications().catch(console.warn);
    }
  }, [user]);

  return (
    <View style={styles.root}>
      {!loading ? user ? <AppNavigator /> : <LoginScreen /> : null}
      <SplashOverlay ready={!loading} />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AuthProvider>
        <Root />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
});
