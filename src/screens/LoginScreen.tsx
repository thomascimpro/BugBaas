import Constants from "expo-constants";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Image, Platform, SafeAreaView, StyleSheet, useWindowDimensions, View } from "react-native";
import { Text, TextInput } from "../components/AppText";
import { BusyDots } from "../components/loading";
import { MotionPressable as Pressable } from "../components/motion";
import { BugArtImage } from "../components/BugArtImage";
import { WalkingBugsLayer } from "../components/WalkingBugsLayer";
import { shouldUseNativeGoogleSignIn } from "../services/googleSignInPlatformPolicy";
import { useFeelPreferences } from "../services/feelPreferences";
import { useI18n } from "../services/i18n";
import { sharedStyles } from "./sharedStyles";

const jar = require("../../assets/garden/jar.png");

function googleSignInModule() {
  if (!shouldUseNativeGoogleSignIn(Platform.OS, Constants.appOwnership)) return null;
  try {
    return require("@react-native-google-signin/google-signin");
  } catch {
    return null;
  }
}

type Props = {
  error: string;
  loading: boolean;
  onGoogleSubmit: (idToken?: string, accessToken?: string) => Promise<void>;
  onSubmit: (email: string, password: string, createAccount: boolean, displayName?: string) => Promise<void>;
};

export function LoginScreen({ error, loading, onGoogleSubmit, onSubmit }: Props) {
  const { t, tr } = useI18n();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [createAccount, setCreateAccount] = useState(false);
  const [emailVisible, setEmailVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleError, setGoogleError] = useState("");
  const handledGoogleTokenRef = useRef("");
  const badgePulse = useRef(new Animated.Value(0)).current;
  const { reducedMotion } = useFeelPreferences();
  // With the e-mail fields open a small phone has no room for the jar.
  const { height } = useWindowDimensions();
  const googleClientId = String(Constants.expoConfig?.extra?.googleClientId || "");

  useEffect(() => {
    const google = googleSignInModule();
    if (!google?.GoogleSignin) return;
    google.GoogleSignin.configure({
      webClientId: googleClientId,
      offlineAccess: false
    });
  }, [googleClientId]);

  useEffect(() => {
    if (reducedMotion) return;
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(badgePulse, {
          toValue: 1,
          duration: 1800,
          useNativeDriver: true
        }),
        Animated.timing(badgePulse, {
          toValue: 0,
          duration: 1800,
          useNativeDriver: true
        })
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [badgePulse, reducedMotion]);

  async function submit(nextCreateAccount = createAccount) {
    setBusy(true);
    await onSubmit(email, password, nextCreateAccount);
    setBusy(false);
  }

  async function submitGoogle() {
    if (!googleClientId) {
      setGoogleError(t("login.googleNotConfigured"));
      return;
    }
    setGoogleBusy(true);
    setGoogleError("");
    if (Platform.OS === "web") {
      try {
        await onGoogleSubmit();
      } catch (error) {
        setGoogleError(error instanceof Error ? error.message : t("login.googleFailed"));
      } finally {
        setGoogleBusy(false);
      }
      return;
    }

    const google = googleSignInModule();
    if (!google?.GoogleSignin) {
      setGoogleError(t("login.googleFailed"));
      setGoogleBusy(false);
      return;
    }
    try {
      await google.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const result = await google.GoogleSignin.signIn();
      if (result.type === "cancelled") {
        setGoogleBusy(false);
        return;
      }

      const idToken = result.data.idToken;
      if (!idToken) {
        setGoogleError(t("login.googleNoToken"));
        setGoogleBusy(false);
        return;
      }
      if (handledGoogleTokenRef.current === idToken) {
        setGoogleBusy(false);
        return;
      }
      handledGoogleTokenRef.current = idToken;
      await onGoogleSubmit(idToken);
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === google.statusCodes.SIGN_IN_CANCELLED) {
        setGoogleBusy(false);
        return;
      }
      setGoogleError(error instanceof Error ? error.message : t("login.googleFailed"));
    } finally {
      setGoogleBusy(false);
    }
  }

  const isBusy = busy || googleBusy || loading;

  return (
    <SafeAreaView style={styles.screen}>
      <WalkingBugsLayer />
      <View style={styles.brand}>
        {!(emailVisible && height < 820) && (
        <Animated.View accessibilityLabel="BugBaas logo" style={[styles.jarWrap, { transform: [{ translateY: badgePulse.interpolate({ inputRange: [0, 1], outputRange: [5, -9] }) }, { rotate: badgePulse.interpolate({ inputRange: [0, 1], outputRange: ["-2deg", "2deg"] }) }] }]}>
          <BugArtImage bugId="lieveheersbeestje" size={92} style={styles.jarBug} />
          <Image source={jar} resizeMode="contain" style={styles.jar} />
        </Animated.View>
        )}
        <Text style={styles.brandName}>BugBaas</Text>
        <Text style={styles.brandLine}>{t("login.tagline")}</Text>
      </View>
      <View style={styles.card}>
        <Pressable style={styles.googlePrimaryButton} disabled={isBusy || !googleClientId} onPress={submitGoogle}>
          {googleBusy ? (
            <BusyDots color="#17211c" />
          ) : (
            <View style={styles.googleContent}>
              <GoogleLogo />
              <Text style={styles.googlePrimaryText}>{t("login.google")}</Text>
            </View>
          )}
        </Pressable>
        <Pressable style={styles.emailToggle} disabled={isBusy} onPress={() => setEmailVisible((current) => !current)}>
          <Text style={styles.emailToggleText}>{emailVisible ? t("login.hideEmail") : t("login.emailLogin")}</Text>
        </Pressable>
        {emailVisible && (
          <>
            <TextInput autoCapitalize="none" keyboardType="email-address" placeholder={t("login.email")} style={sharedStyles.input} value={email} onChangeText={setEmail} />
            <TextInput placeholder={t("login.password")} secureTextEntry style={sharedStyles.input} value={password} onChangeText={setPassword} />
            <Pressable style={sharedStyles.button} disabled={isBusy} onPress={() => submit(false)}>
              {busy || loading ? <BusyDots color="#ffffff" /> : <Text style={sharedStyles.buttonText}>{t("login.emailButton")}</Text>}
            </Pressable>
            <Pressable
              style={createAccount ? sharedStyles.button : sharedStyles.secondaryButton}
              disabled={isBusy}
              onPress={() => {
                if (!createAccount) {
                  setCreateAccount(true);
                  return;
                }
                void submit(true);
              }}
            >
              <Text style={createAccount ? sharedStyles.buttonText : sharedStyles.secondaryButtonText}>
                {createAccount ? t("login.createAccount") : t("login.newEmailAccount")}
              </Text>
            </Pressable>
            {createAccount && (
              <Pressable style={styles.switchButton} disabled={isBusy} onPress={() => setCreateAccount(false)}>
                <Text style={styles.switchText}>{t("login.haveAccount")}</Text>
              </Pressable>
            )}
          </>
        )}
        {!!(error || googleError) && <Text style={sharedStyles.error}>{tr(error || googleError)}</Text>}
      </View>
    </SafeAreaView>
  );
}

function GoogleLogo() {
  return (
    <View style={styles.googleLogo} accessibilityLabel="Google logo">
      <Text style={styles.googleLogoLetter}>G</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: "space-between",
    padding: 18,
    paddingBottom: 30,
    paddingTop: 60
  },
  card: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 28,
    borderWidth: 1,
    padding: 16,
    shadowColor: "#14332a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    zIndex: 1
  },
  brand: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center"
  },
  brandLine: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "800",
    textAlign: "center",
    textShadowColor: "rgba(3,26,16,0.9)",
    textShadowRadius: 8
  },
  brandName: {
    color: "#ffffff",
    fontSize: 54,
    fontWeight: "900",
    lineHeight: 60,
    textShadowColor: "rgba(3,26,16,0.8)",
    textShadowOffset: { height: 4, width: 0 },
    textShadowRadius: 10
  },
  jar: {
    height: "100%",
    position: "absolute",
    width: "100%"
  },
  jarBug: {
    marginTop: 26
  },
  jarWrap: {
    alignItems: "center",
    height: 190,
    justifyContent: "center",
    width: 170
  },
  googlePrimaryButton: {
    alignItems: "center",
    backgroundColor: "#ffc93a",
    borderRadius: 22,
    borderBottomWidth: 4,
    padding: 16
  },
  emailToggle: {
    alignItems: "center",
    marginBottom: 10,
    marginTop: 14,
    paddingVertical: 10
  },
  emailToggleText: {
    color: "#94fad1",
    fontWeight: "900"
  },
  googleContent: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    justifyContent: "center"
  },
  googleLogo: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderRadius: 18,
    height: 26,
    justifyContent: "center",
    width: 26
  },
  googleLogoLetter: {
    color: "#2a62d6",
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: 0
  },
  googlePrimaryText: {
    color: "#ffffff",
    fontWeight: "900"
  },
  switchButton: {
    alignItems: "center",
    marginTop: 12
  },
  switchText: {
    color: "#94fad1",
    fontWeight: "900"
  }
});
