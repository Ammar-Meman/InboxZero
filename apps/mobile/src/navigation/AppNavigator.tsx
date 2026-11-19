import React, { useCallback, useRef } from "react";
import { NavigationContainer, type NavigationContainerRef } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Text } from "react-native";
import { InboxScreen } from "../screens/InboxScreen";
import { DigestScreen } from "../screens/DigestScreen";
import { AccountsScreen } from "../screens/AccountsScreen";
import { EmailDetailScreen } from "../screens/EmailDetailScreen";
import { useNotificationListeners } from "../lib/notifications";
import { colors, fontSize } from "../lib/theme";

// ── Type definitions ──────────────────────────────────────────
export type RootStackParamList = {
  Tabs: undefined;
  EmailDetail: { id: string };
};

type TabParamList = {
  Inbox: undefined;
  Digest: undefined;
  Accounts: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

// ── Tab navigator ─────────────────────────────────────────────
function TabIcon({ label, focused }: { label: string; focused: boolean }) {
  const icons: Record<string, string> = {
    Inbox: "📬",
    Digest: "📊",
    Accounts: "⚙️",
  };
  return (
    <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.5 }}>
      {icons[label] ?? "●"}
    </Text>
  );
}

function TabsNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: "700" },
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.cardBorder,
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontSize: fontSize.xs, fontWeight: "600" },
        tabBarIcon: ({ focused }) => (
          <TabIcon label={route.name} focused={focused} />
        ),
      })}
    >
      <Tab.Screen name="Inbox" component={InboxScreen} />
      <Tab.Screen name="Digest" component={DigestScreen} />
      <Tab.Screen name="Accounts" component={AccountsScreen} />
    </Tab.Navigator>
  );
}

// ── Root stack ─────────────────────────────────────────────────
export function AppNavigator() {
  const navRef = useRef<NavigationContainerRef<RootStackParamList>>(null);

  // When a push notification is tapped, navigate to the email detail.
  const handleNotifTap = useCallback((emailId: string) => {
    navRef.current?.navigate("EmailDetail", { id: emailId });
  }, []);

  useNotificationListeners(handleNotifTap);

  return (
    <NavigationContainer ref={navRef}>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: "700" },
        }}
      >
        <Stack.Screen
          name="Tabs"
          component={TabsNavigator}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="EmailDetail"
          component={EmailDetailScreen}
          options={{ title: "Email" }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

