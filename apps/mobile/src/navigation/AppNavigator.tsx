import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, StyleSheet } from "react-native";
import {
  NavigationContainer,
  type NavigationContainerRef,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { api } from "../lib/api";
import { InboxScreen } from "../screens/InboxScreen";
import { DigestScreen } from "../screens/DigestScreen";
import { AccountsScreen } from "../screens/AccountsScreen";
import { EmailDetailScreen } from "../screens/EmailDetailScreen";
import { AppDrawer } from "../components/AppDrawer";
import { useNotificationListeners } from "../lib/notifications";
import type {
  DrawerRoute,
  EmailAccount,
  EmailsSummaryResponse,
  MailboxFilter,
} from "../lib/types";
import { colors } from "../lib/theme";

// ── Type definitions ──────────────────────────────────────────
export type RootStackParamList = {
  Main: undefined;
  EmailDetail: { id: string };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

function MainContainer() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeRoute, setActiveRoute] = useState<DrawerRoute>("Inbox");
  const [filter, setFilter] = useState<MailboxFilter>({
    category: null,
    accountId: null,
    label: "Inbox",
  });
  const [accounts, setAccounts] = useState<EmailAccount[]>([]);
  const [summary, setSummary] = useState<EmailsSummaryResponse | null>(null);

  const refreshSidebarData = useCallback(async () => {
    try {
      const [accRes, sumRes] = await Promise.all([
        api<{ accounts: EmailAccount[] }>("/accounts"),
        api<EmailsSummaryResponse>("/emails/summary"),
      ]);
      setAccounts(accRes.accounts);
      setSummary(sumRes);
    } catch {
      // Non-fatal if offline or warming up.
    }
  }, []);

  useEffect(() => {
    refreshSidebarData();
  }, [refreshSidebarData]);

  const handleOpenDrawer = useCallback(() => {
    refreshSidebarData();
    setDrawerOpen(true);
  }, [refreshSidebarData]);

  const handleSelectMailbox = useCallback((nextFilter: MailboxFilter) => {
    setFilter(nextFilter);
    setActiveRoute("Inbox");
    setDrawerOpen(false);
  }, []);

  const handleNavigateRoute = useCallback((route: DrawerRoute) => {
    setActiveRoute(route);
    setDrawerOpen(false);
  }, []);

  return (
    <View style={styles.main}>
      {activeRoute === "Inbox" && (
        <InboxScreen
          filter={filter}
          accounts={accounts}
          onOpenDrawer={handleOpenDrawer}
          onOpenDigest={() => setActiveRoute("Digest")}
          onDataUpdated={refreshSidebarData}
        />
      )}
      {activeRoute === "Digest" && (
        <DigestScreen onOpenDrawer={handleOpenDrawer} />
      )}
      {activeRoute === "Settings" && (
        <AccountsScreen
          onOpenDrawer={handleOpenDrawer}
          onAccountsChanged={refreshSidebarData}
        />
      )}

      <AppDrawer
        visible={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        activeRoute={activeRoute}
        filter={filter}
        accounts={accounts}
        summary={summary}
        onSelectMailbox={handleSelectMailbox}
        onNavigateRoute={handleNavigateRoute}
      />
    </View>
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
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: "600" },
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen
          name="Main"
          component={MainContainer}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="EmailDetail"
          component={EmailDetailScreen}
          options={{ title: "Message" }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  main: {
    flex: 1,
    backgroundColor: colors.bg,
  },
});
