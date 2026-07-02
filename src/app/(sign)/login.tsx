/**
 * Login screen.
 *
 * Visual language matches the reference screenshot: light-gray rounded
 * input fields with a small label above the value, generous vertical
 * spacing, a large pill-shaped primary action near the bottom, and a
 * minimal, airy layout with no heavy borders or shadows.
 *
 * Demo auth only — see src/utils/demoAuth.ts for the accepted
 * credentials. On success, navigates to /dashboard. On failure, shows
 * an animated floating toast (never a blocking Alert()).
 */
import React, { useCallback, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  Easing as ReanimatedEasing,
} from "react-native-reanimated";

import { AuthInput } from "@/components/AuthInput";
import { PasswordInput } from "@/components/PasswordInput";
import { PrimaryButton } from "@/components/PrimaryButton";
import { AnimatedToast, AnimatedToastRef } from "@/components/AnimatedToast";
import { Colors } from "@/constants/colors";
import { validateLoginForm } from "../../../utils/validation";
import { attemptDemoLogin } from "../../../utils/demoAuth";

export default function LoginScreen() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [identifierError, setIdentifierError] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();

  const toastRef = useRef<AnimatedToastRef>(null);

  // Simple staggered entrance for the whole form — fade + rise, no
  // external deps, mirrors the "premium" page-load feel used across
  // the rest of the app's animated screens.
  const headerOpacity = useSharedValue(0);
  const headerTranslateY = useSharedValue(16);
  const formOpacity = useSharedValue(0);
  const formTranslateY = useSharedValue(20);

  React.useEffect(() => {
    const easing = ReanimatedEasing.out(ReanimatedEasing.cubic);
    headerOpacity.value = withTiming(1, { duration: 420 });
    headerTranslateY.value = withTiming(0, { duration: 420, easing });
    formOpacity.value = withDelay(120, withTiming(1, { duration: 420 }));
    formTranslateY.value = withDelay(120, withTiming(0, { duration: 420, easing }));
  }, []);

  const headerStyle = useAnimatedStyle(() => ({
    opacity: headerOpacity.value,
    transform: [{ translateY: headerTranslateY.value }],
  }));
  const formStyle = useAnimatedStyle(() => ({
    opacity: formOpacity.value,
    transform: [{ translateY: formTranslateY.value }],
  }));

  const handleLogin = useCallback(async () => {
    const result = validateLoginForm({ identifier, password });
    setIdentifierError(result.identifierError);
    setPasswordError(result.passwordError);

    if (!result.isValid) {
      return;
    }

    setIsSubmitting(true);
    try {
      // Small artificial delay so the button's loading state is
      // perceptible even on a fast demo check — feels intentional
      // rather than instantaneous/cheap.
      await new Promise((resolve) => setTimeout(resolve, 450));
      const success = attemptDemoLogin(identifier, password);

      if (success) {
        router.replace("/dashboard");
      } else {
        toastRef.current?.show({
          message: "Incorrect username or password",
          type: "error",
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  }, [identifier, password]);

  const handleNavigateToSignup = useCallback(() => {
    router.push("/signup");
  }, []);

  return (
    <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 24}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={[styles.header, headerStyle]}>
            <Text style={styles.title}>Welcome back</Text>
            <Text style={styles.subtitle}>Sign in to continue to Kayora Water</Text>
          </Animated.View>

          <Animated.View style={[styles.form, formStyle]}>
            <AuthInput
              label="Username or Email"
              value={identifier}
              onChangeText={(text) => {
                setIdentifier(text);
                if (identifierError) setIdentifierError(undefined);
              }}
              placeholder="admin or admin@kayora.com"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              errorText={identifierError}
              returnKeyType="next"
            />

            <PasswordInput
              label="Password"
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (passwordError) setPasswordError(undefined);
              }}
              placeholder="Enter your password"
              errorText={passwordError}
              returnKeyType="done"
              onSubmitEditing={handleLogin}
            />

            <PrimaryButton
              label="Login"
              onPress={handleLogin}
              loading={isSubmitting}
              style={styles.loginButton}
            />

            <View style={styles.signupRow}>
              <Text style={styles.signupPrompt}>Don&apos;t have an account? </Text>
              <Text style={styles.signupLink} onPress={handleNavigateToSignup}>
                Sign Up
              </Text>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>

      <AnimatedToast ref={toastRef} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 24,
    justifyContent: "center",
  },
  header: {
    marginBottom: 32,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: Colors.darkText,
    letterSpacing: -0.4,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 15,
    color: Colors.grayText,
  },
  form: {
    width: "100%",
  },
  loginButton: {
    marginTop: 12,
  },
  signupRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 24,
  },
  signupPrompt: {
    fontSize: 14,
    color: Colors.grayText,
  },
  signupLink: {
    fontSize: 14,
    color: Colors.primaryBlue,
    fontWeight: "700",
  },
});