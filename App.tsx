import Constants from "expo-constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFonts } from "expo-font";
import * as Application from "expo-application";
import * as Notifications from "expo-notifications";
import React, { useEffect, useRef, useState } from "react";
import { AppState, BackHandler, Image, ImageSourcePropType, KeyboardAvoidingView, Linking, Modal, Platform, SafeAreaView, ScrollView, StyleSheet, View } from "react-native";
import { appFonts, Text } from "./src/components/AppText";
import { BugLoader } from "./src/components/loading";
import { MotionPressable as Pressable, PopIn, ScreenTransition, SeasonAir, SlideToast } from "./src/components/motion";
import { AppNotification, BugComment, BugReport, NotificationSettings, User } from "./src/types";
import { activateBugLamp, applyUserPoints, createOrganizationForUser, ensureUserDocument, getUserById, login, loginWithGoogle, logout, markHelpSeen, recordBugSplat, register, subscribeAuth, syncEngagementPoints, syncMovementKilometers, touchUserActivity, updateUserCharacter, updateUserDisplayName } from "./src/services/userService";
import { activeBugSquadBonuses } from "./src/services/bugSquadService";
import { movementBoostWithBugLamp } from "./src/services/bugLampService";
import { LoginScreen } from "./src/screens/LoginScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { BugListScreen } from "./src/screens/BugListScreen";
import { BugDetailScreen } from "./src/screens/BugDetailScreen";
import { NewBugScreen } from "./src/screens/NewBugScreen";
import { LeaderboardScreen } from "./src/screens/LeaderboardScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { BugDexScreen } from "./src/screens/BugDexScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { RealBugScanScreen } from "./src/screens/RealBugScanScreen";
import { BugSmashDuelScreen } from "./src/screens/BugSmashDuelScreen";
import { sharedStyles } from "./src/screens/sharedStyles";
import { GardenWorld } from "./src/components/GardenWorld";
import { BottomNav } from "./src/components/BottomNav";
import { WalkingBugsLayer } from "./src/components/WalkingBugsLayer";
import { BugDexUnlockModal } from "./src/components/BugDexUnlockModal";
import { RankUpModal } from "./src/components/RankUpModal";
import { BadgeUnlockModal } from "./src/components/BadgeUnlockModal";
import { BugSplatBonusOverlay } from "./src/components/BugSplatBonusOverlay";
import { ForegroundCatchBug } from "./src/components/ForegroundCatchBug";
import { DisplayNameModal } from "./src/components/DisplayNameModal";
import { InAppNotificationToast } from "./src/components/InAppNotificationToast";
import { HelpTourOverlay } from "./src/components/HelpTourOverlay";
import { allBugArtIds, BugArtId } from "./src/services/bugArt";
import { CharacterId, CharacterUnlockContext } from "./src/services/characterService";
import { bugDexEntryName, LanguageProvider, rarityLabel, useI18n } from "./src/services/i18n";
import { showAlert } from "./src/services/appAlert";
import { getBugById } from "./src/services/bugService";
import { BugDexDropResult, BugDexDropSource, BugDexRewardAlreadyClaimedError, claimDailyLoginBug, entryByBugId, grantBugDexReward, grantBugDexRewardOnce, hasBugDexRewardAvailable, pickBugDexRewardEntry, pickQueuedBugDexRewardEntry, prepareDailyLoginBug, rollSpecificBugDexDrop } from "./src/services/bugDexService";
import { badgeDefinitions, getTierForPoints, userTiers, type BadgeDefinition, type BugDexEntry, type UserTier } from "./src/services/pointsService";
import { getFitnessSyncerStatus } from "./src/services/fitnessSyncerService";
import { claimMovementRadarBonuses, claimMovementRadarBonusesForApp, claimQueuedRadarBugs, requestHealthConnectPermissions } from "./src/services/movementRadarService";
import { canRegisterMovementSource, MovementSyncSource } from "./src/services/movementSyncSource";
import { movementRadarXpPerBug } from "./src/services/rewardBalanceService";
import { checkLatestVersion, VersionNotice } from "./src/services/versionService";
import { isStarterBoostActive } from "./src/services/starterBoostService";
import {
  askForPhoneNotifications,
  defaultNotificationSettings,
  dismissPhoneNotification,
  dismissPresentedNotificationsForTarget,
  getNotificationSettings,
  markNotificationRead,
  notifyBugUpdate,
  notifyBugSmashDuelAccepted,
  notifyBugSmashDuelRequest,
  notifyComment,
  notifyNewBug,
  registerPhoneNotificationsForUser,
  saveNotificationSettings,
  showBugDexUnlockNotification,
  showMovementRewardNotification,
  showPhoneNotification,
  subscribeUserNotifications
} from "./src/services/notificationService";
import { subscribeIncomingBugSmashDuelActionCount } from "./src/services/bugSmashDuelService";
import { setRadarRequestCounts } from "./src/services/movementRadarService";
import { getOwnDuelSeasonClaim, previousDuelSeasonId } from "./src/services/duelSeasonService";
import { installWebUiSounds } from "./src/services/soundService";
import { createPendingRewardStore, type StoredReward } from "./src/services/pendingRewardStore";
import { shouldPresentBugDexDropImmediately } from "./src/services/rewardPresentation";
import { subscribeIncomingTradeRequestCount } from "./src/services/tradeService";

export type RouteName = "home" | "bugs" | "new" | "detail" | "leaderboard" | "profile" | "userProfile" | "bugdex" | "realBugScan" | "settings" | "duel";

const startupRetryMs = 5000;
const helpTourVersion = "full-help-v2";
const helpTourVersionKey = (uid: string) => `bugbaas:helpTour:${helpTourVersion}:${uid}`;
const changelogSeenKey = (uid: string, version: string) => `bugbaas:changelog:${version}:${uid}`;
const badgeUnlockSeenKey = (uid: string, badgeId: string) => `bugbaas:badgeUnlock:${uid}:${badgeId}`;
const duelSeasonPopupSeenKey = (uid: string, seasonId: string) => `bugbaas:duelSeasonPopup:${uid}:${seasonId}`;
const commentForegroundSpawnChance = 0.16;
const upvoteForegroundSpawnChance = 0.1;
const maxQueuedForegroundBugs = 12;
const caughtRewardRetryMs = 30_000;
const maxCaughtRewardRetries = 5;
const pendingRewardStore = createPendingRewardStore(AsyncStorage);
const startupEngagementSyncDelayMs = 4000;
const startupMovementCheckDelayMs = 2500;
const startupNotificationRegistrationDelayMs = 3500;
const startupVersionCheckDelayMs = 5000;
const reportActionRewardSources = new Set<BugDexDropSource>(["bug_reported", "comment", "status_update", "bug_fixed", "upvote_given"]);

function initialRoute(): RouteName {
  if (Platform.OS !== "web" || typeof window === "undefined") return "home";
  const normalizedPath = window.location.pathname.replace(/\/+$/, "");
  const search = new URLSearchParams(window.location.search);
  return normalizedPath === "/real-bug-scan" || search.has("real-bug-scan") ? "realBugScan" : "home";
}

function localDayId(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

type PendingForegroundReward = {
  bugId: BugArtId;
  entry: BugDexEntry;
  id: string;
  preparedDrop?: BugDexDropResult;
  preGrantedDrop?: BugDexDropResult;
  source: BugDexDropSource;
  starterBoostBonus?: boolean;
};

// Bugs that just wander by may escape; every other bug was earned and has to survive an app restart.
function isWanderingReward(reward: PendingForegroundReward): boolean {
  return reward.id.startsWith("foreground-");
}

function storedRewardFor(reward: PendingForegroundReward): StoredReward | null {
  if (reward.preparedDrop || reward.preGrantedDrop) return null;
  return { bugId: reward.bugId, id: reward.id, source: reward.source, starterBoostBonus: reward.starterBoostBonus };
}

type RequestTabBadges = {
  duel: number;
  trade: number;
};

const emptyRequestTabBadges: RequestTabBadges = { duel: 0, trade: 0 };

function isRequestNotification(notification: AppNotification) {
  return notification.type === "trade" || notification.type === "duel";
}

type ChangelogFeature = {
  key: string;
  image: ImageSourcePropType;
  tone: "gold" | "green" | "purple";
};

const usefulChangelogByVersion: Record<string, ChangelogFeature[]> = {
  "3.3.0": [
    { key: "changelog.3.3.0.look", image: require("./assets/bugdex/lieveheersbeestje.png"), tone: "green" },
    { key: "changelog.3.3.0.catch", image: require("./assets/bugdex/neushoornkever.png"), tone: "gold" },
    { key: "changelog.3.3.0.fast", image: require("./assets/bugdex/honingbij.png"), tone: "purple" }
  ],
  "3.2.0": [
    { key: "changelog.3.2.0.bug3d", image: require("./assets/bugdex/neushoornkever.png"), tone: "gold" },
    { key: "changelog.3.2.0.garden", image: require("./assets/bugdex/lieveheersbeestje.png"), tone: "green" },
    { key: "changelog.3.2.0.smooth", image: require("./assets/badges/badge-overview.png"), tone: "purple" }
  ],
  "2.10.17": [
    { key: "changelog.2.10.17.art", image: require("./assets/bugdex/grote-wegslak.png"), tone: "gold" },
    { key: "changelog.2.10.17.scan", image: require("./assets/bugdex/lieveheersbeestje.png"), tone: "green" },
    { key: "changelog.2.10.17.fitness", image: require("./assets/badges/kilometer-colony.png"), tone: "purple" }
  ],
  "2.10.11": [
    { key: "changelog.2.10.11.nest", image: require("./assets/bugdex/houtmier.png"), tone: "gold" },
    { key: "changelog.2.10.11.fitness", image: require("./assets/generated/bug-radar-request-signal-hd.png"), tone: "green" },
    { key: "changelog.2.10.11.security", image: require("./assets/badges/kilometer-colony.png"), tone: "purple" }
  ],
  "2.10.10": [
    { key: "changelog.2.10.10.categories", image: require("./assets/generated/bug-smash-duel-concept.jpg"), tone: "green" },
    { key: "changelog.2.10.10.nest", image: require("./assets/bugdex/houtmier.png"), tone: "gold" },
    { key: "changelog.2.10.10.unlocks", image: require("./assets/badges/badge-overview.png"), tone: "purple" }
  ],
  "2.10.9": [
    { key: "changelog.2.10.9.glide", image: require("./assets/bugdex/honingbij.png"), tone: "gold" },
    { key: "changelog.2.10.9.tower", image: require("./assets/minigames/bug-tower/bug-tower-background.png"), tone: "purple" },
    { key: "changelog.2.10.9.bubbles", image: require("./assets/minigames/bubble-swarm/bubble-swarm-background.png"), tone: "green" }
  ],
  "2.10.8": [
    { key: "changelog.2.10.8.tower", image: require("./assets/minigames/bug-tower/bug-tower-background.png"), tone: "purple" },
    { key: "changelog.2.10.8.bubbles", image: require("./assets/minigames/bubble-swarm/bubble-swarm-background.png"), tone: "green" },
    { key: "changelog.2.10.8.practice", image: require("./assets/generated/bug-smash-duel-concept.jpg"), tone: "gold" }
  ],
  "2.2.5": [
    { key: "changelog.2.2.5.arena", image: require("./assets/generated/bug-smash-duel-concept.jpg"), tone: "purple" },
    { key: "changelog.2.2.5.widget", image: require("./assets/generated/bug-radar-request-signal-hd.png"), tone: "green" },
    { key: "changelog.2.2.5.fullscreen", image: require("./assets/generated/bug-squad-empty-jar-hd.png"), tone: "gold" }
  ],
  "2.2.4": [
    { key: "changelog.2.2.4.jars", image: require("./assets/generated/bug-squad-empty-jar-hd.png"), tone: "green" },
    { key: "changelog.2.2.4.duelStart", image: require("./assets/generated/bug-smash-duel-concept.jpg"), tone: "purple" },
    { key: "changelog.2.2.4.weekly", image: require("./assets/generated/bug-radar-request-signal-hd.png"), tone: "gold" }
  ],
  "2.2.3": [
    { key: "changelog.2.2.3.bosses", image: require("./assets/generated/solo-boss-atlas-hd.png"), tone: "purple" },
    { key: "changelog.2.2.3.rewards", image: require("./assets/generated/solo-boss-stag-hd.png"), tone: "gold" },
    { key: "changelog.2.2.3.widget", image: require("./assets/generated/bug-radar-request-signal-hd.png"), tone: "green" }
  ],
  "2.2.2": [
    { key: "changelog.2.2.2.jars", image: require("./assets/generated/bug-squad-empty-jar-hd.png"), tone: "green" },
    { key: "changelog.2.2.2.targets", image: require("./assets/generated/solo-duel-campaign-hd.jpg"), tone: "purple" },
    { key: "changelog.2.2.2.size", image: require("./assets/generated/bugbaas-splash-badge-hd.png"), tone: "gold" }
  ],
  "2.2.1": [
    { key: "changelog.2.2.1.powerups", image: require("./assets/generated/solo-powerups-hd.jpg"), tone: "gold" },
    { key: "changelog.2.2.1.modes", image: require("./assets/generated/bug-smash-duel-concept.jpg"), tone: "purple" },
    { key: "changelog.2.2.1.jars", image: require("./assets/generated/bug-squad-empty-jar-hd.png"), tone: "green" }
  ],
  "2.2.0": [
    { key: "changelog.2.2.0.soloCampaign", image: require("./assets/generated/release-2.2.0-solo-campaign-hd.jpg"), tone: "purple" },
    { key: "changelog.2.2.0.balance", image: require("./assets/generated/solo-duel-campaign-hd.jpg"), tone: "green" },
    { key: "changelog.2.2.0.home", image: require("./assets/generated/bug-squad-empty-jar-hd.png"), tone: "gold" }
  ],
  "2.1.6": [
    { key: "changelog.2.1.6.duelNotify", image: require("./assets/generated/bug-smash-duel-concept.jpg"), tone: "purple" },
    { key: "changelog.2.1.6.helpers", image: require("./assets/generated/bug-squad-empty-jar-hd.png"), tone: "green" },
    { key: "changelog.2.1.6.settings", image: require("./assets/generated/settings-gear-hd.png"), tone: "gold" }
  ],
  "2.1.4": [
    { key: "changelog.2.1.4.install", image: require("./assets/generated/bugbaas-splash-badge-hd.png"), tone: "green" },
    { key: "changelog.2.1.4.duel", image: require("./assets/generated/bug-smash-duel-concept.jpg"), tone: "purple" },
    { key: "changelog.2.1.4.clean", image: require("./assets/generated/bug-swatter-hd.png"), tone: "gold" }
  ],
  "2.1.3": [
    { key: "changelog.2.1.3.clean", image: require("./assets/generated/bugbaas-splash-badge-hd.png"), tone: "green" },
    { key: "changelog.2.1.3.duel", image: require("./assets/generated/bug-smash-duel-concept.jpg"), tone: "purple" },
    { key: "changelog.2.1.3.install", image: require("./assets/generated/bug-swatter-hd.png"), tone: "gold" }
  ],
  "2.1.2": [
    { key: "changelog.2.1.2.duel", image: require("./assets/generated/bug-smash-duel-concept.jpg"), tone: "purple" },
    { key: "changelog.2.1.2.xp", image: require("./assets/generated/bug-squad-empty-jar-hd.png"), tone: "gold" },
    { key: "changelog.2.1.2.android", image: require("./assets/generated/bugbaas-splash-badge-hd.png"), tone: "green" }
  ],
  "2.1.1": [
    { key: "changelog.2.1.1.balance", image: require("./assets/generated/bug-smash-duel-concept.jpg"), tone: "purple" },
    { key: "changelog.2.1.1.hitbox", image: require("./assets/generated/bug-swatter-hd.png"), tone: "gold" },
    { key: "changelog.2.1.1.safety", image: require("./assets/generated/bugbaas-splash-badge-hd.png"), tone: "green" }
  ],
  "2.1.0": [
    { key: "changelog.2.1.0.duel", image: require("./assets/generated/bug-smash-duel-concept.jpg"), tone: "purple" },
    { key: "changelog.2.1.0.swatter", image: require("./assets/generated/bug-swatter-hd.png"), tone: "gold" },
    { key: "changelog.2.1.0.bonus", image: require("./assets/generated/bug-squad-empty-jar-hd.png"), tone: "green" }
  ],
  "2.0.6": [
    { key: "changelog.2.0.6.movement", image: require("./assets/generated/release-2.0.6-hero.jpg"), tone: "green" },
    { key: "changelog.2.0.6.trade", image: require("./assets/generated/bugdex-workshop-shortcut.png"), tone: "gold" },
    { key: "changelog.2.0.6.expo", image: require("./assets/generated/bugbaas-splash-badge-hd.png"), tone: "purple" }
  ],
  "2.0.5": [
    { key: "changelog.2.0.5.profileButtons", image: require("./assets/characters/character-rookie-bug-catcher.png"), tone: "green" },
    { key: "changelog.2.0.5.bugdexCollection", image: require("./assets/generated/bugdex-collection-view-hd.jpg"), tone: "gold" },
    { key: "changelog.2.0.5.radarClaim", image: require("./assets/bugdex/schaatsenrijder.png"), tone: "purple" },
    { key: "changelog.2.0.5.profileReward", image: require("./assets/generated/active-bug-squad-selection-hd.jpg"), tone: "green" }
  ],
  "2.0.3": [
    { key: "changelog.2.0.3.bugdex", image: require("./assets/bugdex/atlaskever.png"), tone: "purple" },
    { key: "changelog.2.0.3.squad", image: require("./assets/generated/active-bug-squad-selection-hd.jpg"), tone: "green" },
    { key: "changelog.2.0.3.radar", image: require("./assets/bugdex/schaatsenrijder.png"), tone: "gold" }
  ],
  "2.0.2": [
    { key: "changelog.2.0.1.movement", image: require("./assets/bugdex/schaatsenrijder.png"), tone: "green" },
    { key: "changelog.2.0.1.bugdex", image: require("./assets/bugdex/koningin-alexandravlinder.png"), tone: "purple" },
    { key: "changelog.2.0.1.badges", image: require("./assets/badges/badge-overview.png"), tone: "gold" },
    { key: "changelog.2.0.1.characters", image: require("./assets/characters/character-golden-net-champion.png"), tone: "gold" },
    { key: "changelog.2.0.1.squad", image: require("./assets/generated/bug-squad-empty-jar-hd.png"), tone: "green" },
    { key: "changelog.2.0.1.apk", image: require("./assets/generated/bugbaas-splash-badge-hd.png"), tone: "purple" }
  ],
  "2.0.1": [
    { key: "changelog.2.0.1.movement", image: require("./assets/bugdex/schaatsenrijder.png"), tone: "green" },
    { key: "changelog.2.0.1.bugdex", image: require("./assets/bugdex/koningin-alexandravlinder.png"), tone: "purple" },
    { key: "changelog.2.0.1.badges", image: require("./assets/badges/badge-overview.png"), tone: "gold" },
    { key: "changelog.2.0.1.characters", image: require("./assets/characters/character-golden-net-champion.png"), tone: "gold" },
    { key: "changelog.2.0.1.squad", image: require("./assets/generated/bug-squad-empty-jar-hd.png"), tone: "green" },
    { key: "changelog.2.0.1.apk", image: require("./assets/generated/bugbaas-splash-badge-hd.png"), tone: "purple" }
  ],
  "2.0.0": [
    { key: "changelog.2.0.0.badges", image: require("./assets/badges/badge-overview.png"), tone: "gold" },
    { key: "changelog.2.0.0.squad", image: require("./assets/generated/bug-squad-empty-jar-hd.png"), tone: "green" },
    { key: "changelog.2.0.0.rank", image: require("./assets/bugdex/atlaskever.png"), tone: "purple" }
  ],
  "1.5.9": [
    { key: "changelog.1.5.9.badges", image: require("./assets/bugdex/lieveheersbeestje.png"), tone: "gold" },
    { key: "changelog.1.5.9.movement", image: require("./assets/bugdex/schaatsenrijder.png"), tone: "green" },
    { key: "changelog.1.5.9.rare", image: require("./assets/bugdex/koningin-alexandravlinder.png"), tone: "purple" },
    { key: "changelog.1.5.9.characters", image: require("./assets/characters/character-golden-net-champion.png"), tone: "gold" }
  ],
  "1.5.8": [
    { key: "changelog.1.5.8.help", image: require("./assets/characters/bugcatcher-classic.png"), tone: "green" },
    { key: "changelog.1.5.8.mythic", image: require("./assets/bugdex/koningin-alexandravlinder.png"), tone: "purple" },
    { key: "changelog.1.5.8.rewards", image: require("./assets/bugdex/pissebed.png"), tone: "gold" }
  ],
  "1.5.7": [
    { key: "changelog.1.5.7.help", image: require("./assets/characters/bugcatcher-classic.png"), tone: "green" },
    { key: "changelog.1.5.7.mythic", image: require("./assets/bugdex/koningin-alexandravlinder.png"), tone: "purple" },
    { key: "changelog.1.5.7.rewards", image: require("./assets/bugdex/pissebed.png"), tone: "gold" }
  ]
};

export default function App() {
  const [fontsLoaded, fontError] = useFonts(appFonts);
  // A failed font never blocks the app: the phone's own letters take over.
  if (!fontsLoaded && !fontError) return null;
  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  );
}

function AppContent() {
  const { t } = useI18n();
  const [route, setRoute] = useState<RouteName>(initialRoute);
  const [user, setUser] = useState<User | null>(null);
  const [selectedBug, setSelectedBug] = useState<BugReport | null>(null);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [duelOpponent, setDuelOpponent] = useState<User | null>(null);
  const [openDuelId, setOpenDuelId] = useState("");
  const [bugDexDrop, setBugDexDrop] = useState<BugDexDropResult | null>(null);
  const [bugDexClaiming, setBugDexClaiming] = useState(false);
  const [rankUpTier, setRankUpTier] = useState<UserTier | null>(null);
  const [badgeUnlock, setBadgeUnlock] = useState<BadgeDefinition | null>(null);
  const [bugDexDropQueue, setBugDexDropQueue] = useState<BugDexDropResult[]>([]);
  const [badgeUnlockQueue, setBadgeUnlockQueue] = useState<BadgeDefinition[]>([]);
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(defaultNotificationSettings);
  const [notification, setNotification] = useState<AppNotification | null>(null);
  const [requestTabBadges, setRequestTabBadges] = useState<RequestTabBadges>(emptyRequestTabBadges);
  const [openBugDexTradeRequest, setOpenBugDexTradeRequest] = useState(0);
  const [helpVisible, setHelpVisible] = useState(false);
  // An answer that was already on its way must not undo the name that was just saved.
  const savedNameRef = useRef<{ name: string; uid: string } | null>(null);
  useEffect(() => {
    const saved = savedNameRef.current;
    if (user && saved?.uid === user.uid && user.nameSet !== true) setUser({ ...user, displayName: saved.name, nameSet: true });
  }, [user]);
  const [helpGateChecked, setHelpGateChecked] = useState(false);
  const [changelogVersion, setChangelogVersion] = useState("");
  const [splatBonusVisible, setSplatBonusVisible] = useState(false);
  const [versionNotice, setVersionNotice] = useState<VersionNotice | null>(null);
  const [pendingForegroundRewards, setPendingForegroundRewards] = useState<PendingForegroundReward[]>([]);
  const [duelFullscreen, setDuelFullscreen] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const [startupFailed, setStartupFailed] = useState(false);
  const retryStartupRef = useRef<() => void>(() => undefined);
  const handleBackRef = useRef<() => boolean>(() => false);
  const appState = useRef(AppState.currentState);
  const movementCheckInProgress = useRef(false);
  const versionCheckInProgress = useRef(false);
  const activeForegroundRewardRef = useRef<PendingForegroundReward | null>(null);
  const pendingForegroundRewardsRef = useRef<PendingForegroundReward[]>([]);
  const userRef = useRef<User | null>(null);
  const previousRankRef = useRef<{ uid: string; minPoints: number } | null>(null);
  const rankRewardsBusyRef = useRef(false);
  const previousBadgesRef = useRef<{ badges: string[]; uid: string } | null>(null);
  const queuedBadgeIdsRef = useRef(new Set<string>());
  const engagementSyncInProgress = useRef(new Set<string>());
  const notificationSettingsRef = useRef<NotificationSettings>(defaultNotificationSettings);
  const handledNotificationResponses = useRef(new Set<string>());
  const dailyLoginClaimedForUsers = useRef(new Set<string>());
  const missedDailyLoginKeys = useRef(new Set<string>());
  const [loginDay, setLoginDay] = useState(localDayId());
  const [dailyLoginAttempt, setDailyLoginAttempt] = useState(0);
  const rewardOwnerUidRef = useRef("");
  const caughtRewardIdsRef = useRef(new Set<string>());
  const grantingRewardIdsRef = useRef(new Set<string>());
  const caughtRewardRetriesRef = useRef(0);
  const pendingNotificationTargetRef = useRef<{ bugId?: string; duelId?: string; notificationId?: string; type?: string } | null>(null);
  const reportActionRewardQueuedDay = useRef("");

  useEffect(() => installWebUiSounds(), []);

  const foregroundUiClear = Boolean(
    user
    && user.nameSet === true
    && !badgeUnlock
    && !bugDexDrop
    && !rankUpTier
    && !notification
    && !helpVisible
    && !changelogVersion
    && !splatBonusVisible
    && !versionNotice
  );
  const foregroundRewardPending = pendingForegroundRewards.length > 0;
  const foregroundBugEnabled = foregroundUiClear && ["home", "bugs", "new", "bugdex", "leaderboard"].includes(route);
  const forcedForegroundRewardEnabled = foregroundUiClear && foregroundRewardPending && !(route === "duel" && duelFullscreen);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const html = document.documentElement;
    const body = document.body;
    const root = document.getElementById("root");
    const previous = [html, body, root].filter(Boolean).map((element) => ({
      element: element as HTMLElement,
      height: (element as HTMLElement).style.height,
      minHeight: (element as HTMLElement).style.minHeight,
      overflow: (element as HTMLElement).style.overflow,
      overscrollBehavior: (element as HTMLElement).style.overscrollBehavior,
      width: (element as HTMLElement).style.width
    }));
    [html, body, root].filter(Boolean).forEach((element) => {
      const target = element as HTMLElement;
      target.style.height = "100%";
      target.style.minHeight = "100%";
      target.style.width = "100%";
      target.style.overflow = "hidden";
      target.style.overscrollBehavior = "none";
    });
    const keepViewportPinned = () => {
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    };
    window.addEventListener("scroll", keepViewportPinned, { passive: true });
    keepViewportPinned();
    return () => {
      window.removeEventListener("scroll", keepViewportPinned);
      previous.forEach(({ element, height, minHeight, overflow, overscrollBehavior, width }) => {
        element.style.height = height;
        element.style.minHeight = minHeight;
        element.style.width = width;
        element.style.overflow = overflow;
        element.style.overscrollBehavior = overscrollBehavior;
      });
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined" || !duelFullscreen) return;
    const targets = [document.documentElement, document.body, document.getElementById("root")].filter(Boolean) as HTMLElement[];
    const previous = targets.map((element) => ({
      element,
      touchCallout: element.style.getPropertyValue("-webkit-touch-callout"),
      userSelect: element.style.userSelect
    }));
    const preventGameMenu = (event: Event) => event.preventDefault();
    targets.forEach((element) => {
      element.style.userSelect = "none";
      element.style.setProperty("-webkit-touch-callout", "none");
    });
    document.addEventListener("contextmenu", preventGameMenu, true);
    document.addEventListener("selectstart", preventGameMenu, true);
    return () => {
      document.removeEventListener("contextmenu", preventGameMenu, true);
      document.removeEventListener("selectstart", preventGameMenu, true);
      previous.forEach(({ element, touchCallout, userSelect }) => {
        element.style.userSelect = userSelect;
        if (touchCallout) element.style.setProperty("-webkit-touch-callout", touchCallout);
        else element.style.removeProperty("-webkit-touch-callout");
      });
    };
  }, [duelFullscreen]);

  function recordUserActivity(currentUser: User, force = false) {
    void touchUserActivity(currentUser, force)
      .then((lastActiveAt) => {
        if (!lastActiveAt) return;
        setUser((existing) => existing?.uid === currentUser.uid ? { ...existing, lastActiveAt } : existing);
      })
      .catch(() => undefined);
  }

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    if (!user) return;
    if (rewardOwnerUidRef.current && rewardOwnerUidRef.current !== user.uid) {
      activeForegroundRewardRef.current = null;
      pendingForegroundRewardsRef.current = [];
      setPendingForegroundRewards([]);
    }
    rewardOwnerUidRef.current = user.uid;
    caughtRewardRetriesRef.current = 0;
    pendingForegroundRewardsRef.current.forEach((reward) => void storeReward(user.uid, reward));
    void restorePendingRewards(user.uid);
    const target = pendingNotificationTargetRef.current;
    pendingNotificationTargetRef.current = null;
    if (target) void openNotificationTarget(target.type, target.bugId, target.notificationId, target.duelId);
  }, [user?.uid]);

  useEffect(() => {
    const interval = setInterval(() => setLoginDay(localDayId()), 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    pendingForegroundRewardsRef.current = pendingForegroundRewards;
  }, [pendingForegroundRewards]);

  useEffect(() => {
    const currentUser = user;
    if (!currentUser) return;
    const uid = currentUser.uid;
    const seasonId = previousDuelSeasonId();
    let active = true;
    async function checkDuelSeasonPopup() {
      const seenKey = duelSeasonPopupSeenKey(uid, seasonId);
      const seen = await AsyncStorage.getItem(seenKey);
      if (seen || !active) return;
      const claim = await getOwnDuelSeasonClaim(uid, seasonId).catch(() => null);
      if (!claim || !active) return;
      await AsyncStorage.setItem(seenKey, "1");
      showAlert(
        "Duel Season afgelopen",
        `Je werd #${claim.rank}. Reward: ${claim.reward.label}. Iedereen begint deze maand weer op 1000 Duel rating.`
      );
    }
    void checkDuelSeasonPopup();
    return () => { active = false; };
  }, [user?.uid]);

  useEffect(() => {
    if (!user) {
      previousRankRef.current = null;
      setRankUpTier(null);
      return;
    }
    const currentTier = getTierForPoints(user.totalPoints);
    const previous = previousRankRef.current;
    if (previous?.uid === user.uid && currentTier.minPoints > previous.minPoints) {
      setRankUpTier(currentTier);
    }
    previousRankRef.current = { uid: user.uid, minPoints: currentTier.minPoints };
    void grantRankRewards(user);
  }, [user?.totalPoints, user?.uid]);

  // The last rewarded rank is kept on the device, so a reward that failed is given at the next points change or start.
  async function grantRankRewards(appUser: User) {
    if (rankRewardsBusyRef.current) return;
    rankRewardsBusyRef.current = true;
    const key = `bugbaas:rewarded-rank:${appUser.uid}`;
    let points = appUser.totalPoints;
    try {
      const stored = await AsyncStorage.getItem(key);
      const rewardedPoints = stored === null ? null : Number(stored);
      do {
        points = userRef.current?.uid === appUser.uid ? userRef.current.totalPoints : points;
        if (rewardedPoints === null) {
          await AsyncStorage.setItem(key, String(getTierForPoints(points).minPoints));
          return;
        }
        for (const tier of userTiers.slice(3)) {
          if (tier.minPoints <= rewardedPoints || tier.minPoints > points) continue;
          const drop = await grantBugDexRewardOnce(appUser, "rank_up", `rank-up-${tier.minPoints}`);
          await AsyncStorage.setItem(key, String(tier.minPoints));
          if (drop && userRef.current?.uid === appUser.uid) showBugDexDrop(drop);
        }
      } while (userRef.current?.uid === appUser.uid && getTierForPoints(userRef.current.totalPoints).minPoints > getTierForPoints(points).minPoints);
    } catch {
      // Tried again at the next points change or start.
    } finally {
      rankRewardsBusyRef.current = false;
    }
  }

  const badgeNamesKey = (user?.badges ?? []).join("|");

  function badgeDefinitionsForNames(badgeNames: string[]): BadgeDefinition[] {
    return badgeNames
      .map((badgeName) => badgeDefinitions.find((definition) => definition.name === badgeName))
      .filter((definition): definition is BadgeDefinition => Boolean(definition));
  }

  function queueBadgeUnlocks(badges: BadgeDefinition[]) {
    if (!badges.length) return;
    setBadgeUnlockQueue((queue) => {
      const knownIds = new Set(queuedBadgeIdsRef.current);
      if (badgeUnlock) knownIds.add(badgeUnlock.id);
      const additions = badges.filter((badge) => !knownIds.has(badge.id));
      additions.forEach((badge) => queuedBadgeIdsRef.current.add(badge.id));
      return additions.length ? [...queue, ...additions] : queue;
    });
  }

  async function queueUnseenBadgeUnlocks(badges: BadgeDefinition[]) {
    if (!userRef.current || !badges.length) return;
    const uid = userRef.current.uid;
    const pairs = await AsyncStorage.multiGet(badges.map((badge) => badgeUnlockSeenKey(uid, badge.id)));
    const seenKeys = new Set(pairs.filter(([, value]) => Boolean(value)).map(([key]) => key));
    queueBadgeUnlocks(badges.filter((badge) => !seenKeys.has(badgeUnlockSeenKey(uid, badge.id))));
  }

  useEffect(() => {
    if (!user) {
      previousBadgesRef.current = null;
      queuedBadgeIdsRef.current.clear();
      setBadgeUnlock(null);
      setBadgeUnlockQueue([]);
      return;
    }

    const currentBadges = user.badges ?? [];
    const previous = previousBadgesRef.current;
    if (previous?.uid === user.uid) {
      const previousBadges = new Set(previous.badges);
      const newBadges = badgeDefinitionsForNames(currentBadges.filter((badgeName) => !previousBadges.has(badgeName)));
      void queueUnseenBadgeUnlocks(newBadges).catch(() => undefined);
    } else {
      queuedBadgeIdsRef.current.clear();
      setBadgeUnlock(null);
      setBadgeUnlockQueue([]);
    }
    previousBadgesRef.current = { badges: currentBadges, uid: user.uid };
  }, [badgeNamesKey, badgeUnlock, user?.uid]);

  useEffect(() => {
    if (badgeUnlock || rankUpTier || bugDexDrop || notification || helpVisible || changelogVersion || splatBonusVisible || versionNotice) return;
    const [nextBadge, ...remaining] = badgeUnlockQueue;
    if (!nextBadge) return;
    setBadgeUnlock(nextBadge);
    setBadgeUnlockQueue(remaining);
  }, [badgeUnlock, badgeUnlockQueue, bugDexDrop, changelogVersion, helpVisible, notification, rankUpTier, splatBonusVisible, versionNotice]);

  useEffect(() => {
    if (
      bugDexDrop
      || activeForegroundRewardRef.current
      || pendingForegroundRewards.length > 0
      || badgeUnlock
      || rankUpTier
      || notification
      || helpVisible
      || changelogVersion
      || splatBonusVisible
      || versionNotice
    ) return;
    const [nextDrop, ...remaining] = bugDexDropQueue;
    if (!nextDrop) return;
    setBugDexDrop(nextDrop);
    setBugDexDropQueue(remaining);
  }, [badgeUnlock, bugDexDrop, bugDexDropQueue, changelogVersion, helpVisible, notification, pendingForegroundRewards.length, rankUpTier, splatBonusVisible, versionNotice]);

  useEffect(() => {
    notificationSettingsRef.current = notificationSettings;
  }, [notificationSettings]);

  useEffect(() => {
    let run = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribeAuth((nextUser) => {
      const currentRun = ++run;
      let loading = false;
      clearTimeout(retryTimer);
      setStartupFailed(false);
      if (!nextUser) {
        setUser(null);
        setAuthLoading(false);
        return;
      }
      const loadUser = async () => {
        if (loading) return;
        loading = true;
        clearTimeout(retryTimer);
        try {
          const appUser = await ensureUserDocument(nextUser);
          if (currentRun !== run) return;
          setUser(appUser);
          setStartupFailed(false);
          scheduleEngagementSync(appUser);
        } catch {
          // Still signed in, only the profile could not be loaded: keep trying instead of showing the login screen.
          if (currentRun !== run || userRef.current?.uid === nextUser.uid) return;
          setStartupFailed(true);
          retryTimer = setTimeout(() => void loadUser(), startupRetryMs);
        } finally {
          loading = false;
          if (currentRun === run) setAuthLoading(false);
        }
      };
      retryStartupRef.current = () => void loadUser();
      void loadUser();
    });
    return () => {
      run += 1;
      clearTimeout(retryTimer);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    // Registered once, before any screen: screens and minigames that add their own handler go first.
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => handleBackRef.current());
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void checkForVersionUpdate(), startupVersionCheckDelayMs);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const openAppUrl = (url: string | null) => {
      const fitnessSyncerResult = fitnessSyncerResultFromUrl(url);
      if (fitnessSyncerResult) {
        setSelectedBug(null);
        setSelectedUser(null);
        setRoute("settings");
        if (Platform.OS === "web" && typeof window !== "undefined") window.history.replaceState({}, "", window.location.pathname);
        return;
      }

      const bugId = radarBugIdFromUrl(url);
      if (!bugId) return;
      setSelectedBug(null);
      setSelectedUser(null);
      setRoute("home");
      const entry = entryByBugId(bugId);
      if (!entry) return;
      queueForegroundReward({
        bugId,
        entry,
        id: `deeplink-${bugId}-${Date.now()}-${Math.random()}`,
        source: "bug_splat"
      });
    };

    void Linking.getInitialURL().then(openAppUrl).catch(() => undefined);
    const subscription = Linking.addEventListener("url", (event) => openAppUrl(event.url));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      appState.current = nextState;
      if (nextState === "active") {
        const currentUser = userRef.current;
        if (currentUser) {
          recordUserActivity(currentUser);
          caughtRewardRetriesRef.current = 0;
          void restorePendingRewards(currentUser.uid);
        }
        setLoginDay(localDayId());
        if (missedDailyLoginKeys.current.size > 0) {
          missedDailyLoginKeys.current.forEach((key) => dailyLoginClaimedForUsers.current.delete(key));
          missedDailyLoginKeys.current.clear();
          setDailyLoginAttempt((current) => current + 1);
        }
        void checkMovementRadarBonuses();
        void checkForVersionUpdate();
      }
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!user) return () => undefined;
    recordUserActivity(user, true);
    const interval = setInterval(() => {
      if (appState.current === "active") recordUserActivity(user);
    }, 60 * 1000);
    return () => clearInterval(interval);
  }, [user?.uid]);

  useEffect(() => {
    if (!user?.uid || user.nameSet !== true) return;
    const startupTimer = setTimeout(() => void checkMovementRadarBonuses(), startupMovementCheckDelayMs);
    const interval = setInterval(() => void checkMovementRadarBonuses(), 15 * 60 * 1000);
    return () => {
      clearTimeout(startupTimer);
      clearInterval(interval);
    };
  }, [user?.uid, user?.nameSet]);

  useEffect(() => {
    if (!user) return;
    void getNotificationSettings(user).then(setNotificationSettings);
    const timer = setTimeout(() => {
      void registerPhoneNotificationsForUser(user).then((updated) => {
        if (updated) setUser(updated);
      }).catch(() => undefined);
    }, startupNotificationRegistrationDelayMs);
    return () => clearTimeout(timer);
  }, [user?.uid]);

  useEffect(() => {
    setHelpGateChecked(false);
    if (!user || user.nameSet !== true) return;
    let active = true;
    void AsyncStorage.getItem(helpTourVersionKey(user.uid)).then((seenVersion) => {
      if (!active) return;
      if (user.helpSeen === false || !seenVersion) setHelpVisible(true);
      setHelpGateChecked(true);
    }).catch(() => {
      if (active && user.helpSeen === false) setHelpVisible(true);
      if (active) setHelpGateChecked(true);
    });
    return () => {
      active = false;
    };
  }, [user?.helpSeen, user?.nameSet, user?.uid]);

  useEffect(() => {
    if (!user || user.nameSet !== true || !helpGateChecked || helpVisible || badgeUnlock || bugDexDrop || notification || splatBonusVisible || versionNotice) return;
    const currentVersion = currentAppVersion();
    const changelogItems = usefulChangelogByVersion[currentVersion];
    if (!currentVersion || !changelogItems?.length) return;
    let active = true;
    void AsyncStorage.getItem(changelogSeenKey(user.uid, currentVersion)).then((seen) => {
      if (!active || seen) return;
      setChangelogVersion(currentVersion);
      void AsyncStorage.setItem(changelogSeenKey(user.uid, currentVersion), "true").catch(() => undefined);
    }).catch(() => undefined);
    return () => {
      active = false;
    };
  }, [badgeUnlock, bugDexDrop, helpGateChecked, helpVisible, notification, splatBonusVisible, user?.nameSet, user?.uid, versionNotice]);

  useEffect(() => {
    if (!user || user.nameSet !== true || !helpGateChecked || helpVisible || changelogVersion || badgeUnlock || bugDexDrop || notification || splatBonusVisible || versionNotice) return;
    const loginKey = `${user.uid}:${loginDay}`;
    if (dailyLoginClaimedForUsers.current.has(loginKey)) return;
    dailyLoginClaimedForUsers.current.add(loginKey);
    void prepareDailyLoginBug(user).then((drop) => {
      if (drop) showBugDexDrop(drop);
    }).catch(() => {
      dailyLoginClaimedForUsers.current.delete(loginKey);
    });
  }, [dailyLoginAttempt, loginDay, badgeUnlock, bugDexDrop, changelogVersion, helpGateChecked, helpVisible, notification, splatBonusVisible, user?.nameSet, user?.uid, versionNotice]);

  useEffect(() => {
    if (!user) return () => undefined;
    return subscribeUserNotifications(user, notificationSettings, (nextNotification) => {
      if (appState.current === "active") {
        if (!isRequestNotification(nextNotification)) setNotification(nextNotification);
        if (nextNotification.type === "trade" || nextNotification.type === "comment" || nextNotification.type === "duel") void showPhoneNotification(nextNotification).catch(() => undefined);
        return;
      }
      void showPhoneNotification(nextNotification).catch(() => undefined);
    });
  }, [notificationSettings, user?.uid]);

  useEffect(() => {
    if (!user) {
      setRequestTabBadges(emptyRequestTabBadges);
      void setRadarRequestCounts(0, 0).catch(() => undefined);
      return () => undefined;
    }
    let tradeCount = 0;
    let duelCount = 0;
    const publishCounts = () => {
      setRequestTabBadges({ trade: tradeCount, duel: duelCount });
      void setRadarRequestCounts(tradeCount, duelCount).catch(() => undefined);
    };
    const unsubscribeTrades = subscribeIncomingTradeRequestCount(user, (count) => {
      tradeCount = count;
      publishCounts();
    });
    const unsubscribeDuels = subscribeIncomingBugSmashDuelActionCount(user, (count) => {
      duelCount = count;
      publishCounts();
    });
    return () => {
      unsubscribeTrades();
      unsubscribeDuels();
    };
  }, [user?.uid]);

  useEffect(() => {
    function handleResponse(response: Notifications.NotificationResponse) {
      const request = response.notification.request;
      const contentData = request.content.data as { bugId?: string; duelId?: string; notificationId?: string; type?: string };
      const responseKey = `${request.identifier}:${response.actionIdentifier}`;
      if (handledNotificationResponses.current.has(responseKey)) return;
      handledNotificationResponses.current.add(responseKey);
      void dismissPhoneNotification(request.identifier);
      if (!userRef.current) {
        // Opened from a notification while the app is still signing in: continue once the user is known.
        pendingNotificationTargetRef.current = contentData;
        return;
      }
      void openNotificationTarget(contentData.type, contentData.bugId, contentData.notificationId, contentData.duelId);
    }

    const subscription = Notifications.addNotificationResponseReceivedListener(handleResponse);
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) handleResponse(response);
    }).catch(() => undefined);
    return () => subscription.remove();
  }, []);

  async function handleLogin(email: string, password: string, createAccount: boolean, displayName?: string) {
    setAuthError("");
    try {
      const appUser = createAccount ? await register(email, password, displayName) : await login(email, password);
      setUser(appUser);
      scheduleEngagementSync(appUser);
      setRoute("home");
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Inloggen mislukt.");
    }
  }

  async function handleGoogleLogin(idToken?: string, accessToken?: string) {
    setAuthError("");
    try {
      const appUser = await loginWithGoogle(idToken, accessToken);
      setUser(appUser);
      scheduleEngagementSync(appUser);
      setRoute("home");
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Google-login mislukt.");
    }
  }

  async function handleLogout() {
    await logout();
    setUser(null);
    setSelectedBug(null);
    setSelectedUser(null);
    setDuelOpponent(null);
    setOpenDuelId("");
    setRoute("home");
  }

  async function handleDisplayNameSave(displayName: string) {
    if (!user) return;
    const updated = await updateUserDisplayName(user, displayName);
    savedNameRef.current = { name: updated.displayName, uid: updated.uid };
    setUser(updated);
  }

  async function handleCharacterSave(characterId: CharacterId, context?: CharacterUnlockContext) {
    if (!user) return;
    setUser(await updateUserCharacter(user, characterId, context));
  }

  async function handleCreateOrganization(organizationName: string) {
    if (!user) return;
    setUser(await createOrganizationForUser(user, organizationName));
  }

  async function finishHelpTour() {
    setHelpVisible(false);
    if (!user) return;
    void AsyncStorage.setItem(helpTourVersionKey(user.uid), "true").catch(() => undefined);
    if (user.helpSeen === true) return;
    try {
      setUser(await markHelpSeen(user));
    } catch {
      setUser({ ...user, helpSeen: true });
    }
  }

  function closeChangelog() {
    const currentVersion = changelogVersion;
    setChangelogVersion("");
    if (user && currentVersion) {
      void AsyncStorage.setItem(changelogSeenKey(user.uid, currentVersion), "true").catch(() => undefined);
    }
  }

  function closeBadgeUnlock() {
    const currentBadge = badgeUnlock;
    setBadgeUnlock(null);
    if (user && currentBadge) {
      void AsyncStorage.setItem(badgeUnlockSeenKey(user.uid, currentBadge.id), "true").catch(() => undefined);
    }
  }

  async function refreshUser() {
    if (!user) return;
    const updated = await getUserById(user.uid);
    if (updated) setUser(updated);
  }

  function scheduleEngagementSync(appUser: User) {
    if (engagementSyncInProgress.current.has(appUser.uid)) return;
    engagementSyncInProgress.current.add(appUser.uid);
    setTimeout(() => {
      void syncEngagementPoints(appUser).then((updated) => {
        if (userRef.current?.uid === updated.uid) setUser(updated);
      }).catch(() => undefined).finally(() => {
        engagementSyncInProgress.current.delete(appUser.uid);
      });
    }, startupEngagementSyncDelayMs);
  }

  async function maybeShowBugDexDrop(dropPromise: Promise<BugDexDropResult | null>) {
    try {
      const drop = await dropPromise;
      if (drop?.updatedUser) setUser(drop.updatedUser);
      if (drop) showBugDexDrop(drop);
    } catch {
      // BugDex rewards should never block core app actions.
    }
  }

  function showBugDexDrop(drop: BugDexDropResult) {
    if (drop.rewardType === "bug" && shouldPresentBugDexDropImmediately(drop.source)) {
      presentBugDexDrop(drop, true);
      return;
    }
    if (drop.rewardType === "bug") {
      queueForegroundReward({
        bugId: drop.entry.id as BugArtId,
        entry: drop.entry,
        id: `drop-${drop.source}-${drop.entry.id}-${Date.now()}-${Math.random()}`,
        preparedDrop: drop.source === "daily_login" ? drop : undefined,
        preGrantedDrop: drop.source === "daily_login" ? undefined : drop,
        source: drop.source
      });
      return;
    }
    presentBugDexDrop(drop);
  }

  function presentBugDexDrop(drop: BugDexDropResult, forceImmediate = false) {
    if (drop.rewardType === "bug" && drop.isNew && notificationSettingsRef.current.bugdex) {
      void showBugDexUnlockNotification(bugDexEntryName(drop.entry, t), rarityLabel(drop.entry.rarity, t)).catch(() => undefined);
    }
    if (!forceImmediate && route !== "duel" && (activeForegroundRewardRef.current || pendingForegroundRewardsRef.current.length > 0)) {
      setBugDexDropQueue((queue) => [...queue, drop]);
      return;
    }
    setBugDexDrop((current) => {
      if (current) {
        setBugDexDropQueue((queue) => [...queue, drop]);
        return current;
      }
      return drop;
    });
  }

  function queueForegroundReward(reward: PendingForegroundReward) {
    if (isWanderingReward(reward) && pendingForegroundRewardsRef.current.length >= maxQueuedForegroundBugs) return;
    updateForegroundRewards((queue) => [...queue, reward]);
    const uid = userRef.current?.uid;
    if (uid && !isWanderingReward(reward)) void storeReward(uid, reward);
  }

  function updateForegroundRewards(update: (queue: PendingForegroundReward[]) => PendingForegroundReward[]) {
    pendingForegroundRewardsRef.current = update(pendingForegroundRewardsRef.current);
    setPendingForegroundRewards(pendingForegroundRewardsRef.current);
  }

  async function storeReward(uid: string, reward: PendingForegroundReward, caught = false) {
    const stored = storedRewardFor(reward);
    if (stored) await pendingRewardStore.save(uid, { ...stored, caught }).catch(() => undefined);
  }

  async function restorePendingRewards(uid: string) {
    const stored = await pendingRewardStore.load(uid).catch(() => []);
    if (userRef.current?.uid !== uid) return;
    stored.filter((reward) => reward.caught).forEach((reward) => void grantCaughtReward(uid, reward));
    const waiting = stored.flatMap((reward): PendingForegroundReward[] => {
      const entry = entryByBugId(reward.bugId);
      const known = pendingForegroundRewardsRef.current.some((item) => item.id === reward.id);
      if (!entry || known || reward.caught || caughtRewardIdsRef.current.has(reward.id)) return [];
      return [{ bugId: entry.id as BugArtId, entry, id: reward.id, source: reward.source as BugDexDropSource, starterBoostBonus: reward.starterBoostBonus }];
    });
    if (waiting.length > 0) updateForegroundRewards((queue) => [...queue, ...waiting]);
  }

  async function grantCaughtReward(uid: string, reward: StoredReward) {
    const currentUser = userRef.current;
    if (currentUser?.uid !== uid || grantingRewardIdsRef.current.has(reward.id)) return;
    grantingRewardIdsRef.current.add(reward.id);
    try {
      const drop = await rollSpecificBugDexDrop(currentUser, reward.bugId, reward.source as BugDexDropSource, 1, `caught-${reward.id}`);
      await pendingRewardStore.remove(uid, reward.id).catch(() => undefined);
      if (!drop || userRef.current?.uid !== uid) return;
      presentBugDexDrop(drop);
      if (!reward.starterBoostBonus) queueStarterBoostBugRoll(drop.source, userRef.current, bugDropEntryId(drop));
    } catch (error) {
      if (error instanceof BugDexRewardAlreadyClaimedError) {
        await pendingRewardStore.remove(uid, reward.id).catch(() => undefined);
        return;
      }
      // Still stored as caught: try again shortly, and otherwise the next time the app opens.
      if (caughtRewardRetriesRef.current < maxCaughtRewardRetries) {
        caughtRewardRetriesRef.current += 1;
        setTimeout(() => void grantCaughtReward(uid, reward), caughtRewardRetryMs);
      }
    } finally {
      grantingRewardIdsRef.current.delete(reward.id);
    }
  }

  function offerDailyLoginBugAgain() {
    const uid = userRef.current?.uid;
    if (uid) missedDailyLoginKeys.current.add(`${uid}:${localDayId()}`);
  }

  function queueStarterBoostBugRoll(source: BugDexDropSource, appUser: User, excludeBugId?: string) {
    if (!isStarterBoostActive(appUser) || source === "combine") return;
    const entry = pickQueuedBugDexRewardEntry(appUser, source);
    if (!entry || entry.id === excludeBugId) return;
    queueForegroundReward({
      bugId: entry.id as BugArtId,
      entry,
      id: `starter-boost-${source}-${entry.id}-${Date.now()}-${Math.random()}`,
      // Sources with one reward per day are already used up by the first bug, so book the bonus as a caught bug.
      source: reportActionRewardSources.has(source) || source === "solo_campaign_clear" ? "bug_splat" : source,
      starterBoostBonus: true
    });
  }

  function bugDropEntryId(drop: BugDexDropResult | null | undefined): string | undefined {
    return drop?.rewardType === "bug" ? drop.entry.id : undefined;
  }

  function queueGuaranteedBugDexReward(source: BugDexDropSource, appUser = userRef.current) {
    if (!appUser) return;
    const entry = pickBugDexRewardEntry(appUser, source);
    queueForegroundReward({
      bugId: entry.id as BugArtId,
      entry,
      id: `reward-${source}-${entry.id}-${Date.now()}-${Math.random()}`,
      source
    });
  }

  function queueRolledBugDexReward(source: BugDexDropSource, appUser = userRef.current) {
    if (!appUser) return;
    const entry = pickQueuedBugDexRewardEntry(appUser, source);
    if (!entry) return;
    queueForegroundReward({
      bugId: entry.id as BugArtId,
      entry,
      id: `roll-${source}-${entry.id}-${Date.now()}-${Math.random()}`,
      source
    });
  }

  async function canQueueBugDexReward(source: BugDexDropSource, appUser: User): Promise<boolean> {
    if (!reportActionRewardSources.has(source)) return true;
    const dayKey = `${appUser.uid}:${localDayId()}`;
    if (reportActionRewardQueuedDay.current === dayKey) return false;
    const available = await hasBugDexRewardAvailable(appUser, source);
    if (available) reportActionRewardQueuedDay.current = dayKey;
    return available;
  }

  async function closeBugDexDrop() {
    if (bugDexDrop?.source === "daily_login" && !bugDexDrop.updatedUser) {
      const currentUser = userRef.current;
      if (!currentUser || bugDexClaiming) return;
      setBugDexClaiming(true);
      try {
        const claimedDrop = await claimDailyLoginBug(currentUser, bugDexDrop);
        if (claimedDrop?.updatedUser) setUser(claimedDrop.updatedUser);
      } catch {
        return;
      } finally {
        setBugDexClaiming(false);
      }
    }
    await dismissPresentedNotificationsForTarget({ type: "bugdex" }).catch(() => undefined);
    const [nextDrop, ...remaining] = bugDexDropQueue;
    setBugDexDrop(nextDrop ?? null);
    setBugDexDropQueue(remaining);
  }

  function rewardActivity(source: BugDexDropSource) {
    if (!user) return;
    const currentUser = user;
    void canQueueBugDexReward(source, currentUser).then((available) => {
      if (available && userRef.current?.uid === currentUser.uid) queueRolledBugDexReward(source, currentUser);
    }).catch(() => undefined);
  }

  function rewardGuaranteedActivity(source: BugDexDropSource) {
    if (!user) return;
    const currentUser = user;
    void canQueueBugDexReward(source, currentUser).then((available) => {
      if (available && userRef.current?.uid === currentUser.uid) queueGuaranteedBugDexReward(source, currentUser);
    }).catch(() => undefined);
  }

  async function showClaimedRadarBugs(bugIds: BugArtId[]) {
    const currentUser = userRef.current;
    if (!currentUser || bugIds.length === 0) return;
    for (const bugId of bugIds) {
      const entry = entryByBugId(bugId);
      if (!entry) continue;
      queueForegroundReward({
        bugId,
        entry,
        id: `radar-${bugId}-${Date.now()}-${Math.random()}`,
        source: "bug_splat"
      });
    }
    try {
      const xpUser = await applyUserPoints(currentUser.uid, bugIds.length * movementRadarXpPerBug, 0);
      if (xpUser) setUser(xpUser);
    } catch {
      // Movement XP is additive; radar BugDex rewards should still be shown.
    }
    await dismissPresentedNotificationsForTarget({ type: "movement" }).catch(() => undefined);
  }

  function queueForegroundBug(chance = 1) {
    if (Math.random() > chance) return;
    const currentUser = userRef.current;
    if (!currentUser) return;
    const entry = pickQueuedBugDexRewardEntry(currentUser, "bug_splat");
    if (!entry) return;
    const bugId = entry.id as BugArtId;
    queueForegroundReward({
      bugId,
      entry,
      id: `foreground-${bugId}-${Date.now()}-${Math.random()}`,
      source: "bug_splat"
    });
  }

  function rewardBugFixed() {
    if (!user) return;
    rewardGuaranteedActivity("bug_fixed");
  }

  async function handleBugSplat() {
    if (!user) return;
    try {
      const result = await recordBugSplat(user);
      setUser(result.user);
      if (result.milestone) queueRolledBugDexReward("bug_splat", result.user);
    } catch {
      // Background splat rewards should never interrupt normal app use.
    }
  }

  async function handleForegroundBugCaught(xp: number, bugId: string, rarity: "common" | "rare" | "epic" | "legendary" | "mythic") {
    if (!user) return;
    const pendingReward = activeForegroundRewardRef.current?.bugId === bugId ? activeForegroundRewardRef.current : null;
    activeForegroundRewardRef.current = null;
    if (pendingReward) {
      caughtRewardIdsRef.current.add(pendingReward.id);
      updateForegroundRewards((queue) => queue.filter((reward) => reward.id !== pendingReward.id));
      await storeReward(user.uid, pendingReward, true);
    }
    let rewardUser = user;
    let splatMilestone = false;
    try {
      const updated = await applyUserPoints(user.uid, xp, 0);
      if (updated) {
        rewardUser = updated;
        setUser(updated);
      }
    } catch {
      // XP must never block the foreground BugDex reward.
    }
    try {
      const splatResult = await recordBugSplat(rewardUser);
      rewardUser = splatResult.user;
      splatMilestone = splatResult.milestone;
      setUser(splatResult.user);
    } catch {
      // Splat stats must never block the foreground BugDex reward.
    }
    try {
      if (pendingReward) {
        if (pendingReward.preGrantedDrop) {
          presentBugDexDrop(pendingReward.preGrantedDrop);
          if (!pendingReward.starterBoostBonus) queueStarterBoostBugRoll(pendingReward.preGrantedDrop.source, rewardUser, bugDropEntryId(pendingReward.preGrantedDrop));
          return;
        }
        if (pendingReward.preparedDrop?.source === "daily_login") {
          const claimedDrop = await claimDailyLoginBug(rewardUser, pendingReward.preparedDrop);
          if (claimedDrop?.updatedUser) setUser(claimedDrop.updatedUser);
          if (claimedDrop) {
            presentBugDexDrop(claimedDrop);
            if (!pendingReward.starterBoostBonus) queueStarterBoostBugRoll(claimedDrop.source, claimedDrop.updatedUser ?? rewardUser, bugDropEntryId(claimedDrop));
          }
          return;
        }
        const storedReward = storedRewardFor(pendingReward);
        if (storedReward) await grantCaughtReward(rewardUser.uid, storedReward);
        return;
      }
      const caughtBugDrop = await rollSpecificBugDexDrop(rewardUser, bugId, "bug_splat", 1);
      if (caughtBugDrop) {
        presentBugDexDrop(caughtBugDrop);
        queueStarterBoostBugRoll(caughtBugDrop.source, rewardUser, bugDropEntryId(caughtBugDrop));
      } else if (splatMilestone) {
        queueRolledBugDexReward("bug_splat", rewardUser);
      }
    } catch {
      if (pendingReward?.preparedDrop) offerDailyLoginBugAgain();
      // Foreground catch rewards should never interrupt normal app use.
    }
  }

  async function checkMovementRadarBonuses() {
    const currentUser = userRef.current;
    if (!currentUser || currentUser.nameSet !== true || movementCheckInProgress.current) return;
    movementCheckInProgress.current = true;
    try {
      const result = await claimMovementRadarBonuses(movementBoostForUser(currentUser));
      await registerMovementKilometers(result.estimatedKm, result.estimatedWeekKm);
      if (result.awarded > 0 && notificationSettingsRef.current.movement) {
        await showMovementRewardNotification(result.awarded);
      }
    } catch {
      // Movement radar bonuses are optional and must never interrupt the app.
    } finally {
      movementCheckInProgress.current = false;
    }
  }

  async function registerMovementKilometers(estimatedKm: number, estimatedWeekKm?: number, source: MovementSyncSource = "health_connect") {
    const currentUser = userRef.current;
    if (!currentUser || (estimatedKm <= 0 && (estimatedWeekKm ?? 0) <= 0)) return;
    const fitnessSyncerConnected = source === "fitness_syncer" || Boolean((await getFitnessSyncerStatus())?.connected);
    if (!canRegisterMovementSource(source, fitnessSyncerConnected)) return;
    // FitnessSyncer counts days in UTC: just after local midnight its "today" is still yesterday.
    if (source === "fitness_syncer" && new Date().toISOString().slice(0, 10) !== localDayId()) return;
    const updated = await syncMovementKilometers(currentUser, estimatedKm, estimatedWeekKm);
    setUser(updated);
    userRef.current = updated;
  }

  async function checkForVersionUpdate() {
    if (versionCheckInProgress.current) return;
    const currentVersion = currentAppVersion();
    if (!currentVersion) return;
    versionCheckInProgress.current = true;
    try {
      setVersionNotice(await checkLatestVersion(currentVersion));
    } catch {
      // Update checks are optional and should never interrupt app startup.
    } finally {
      versionCheckInProgress.current = false;
    }
  }

  function squadBonuses() {
    return activeBugSquadBonuses(user ?? undefined);
  }

  function movementBoostForUser(currentUser: User | null | undefined = user) {
    return movementBoostWithBugLamp(currentUser ?? undefined, activeBugSquadBonuses(currentUser ?? undefined).movement_boost);
  }

  async function handleActivateBugLamp() {
    if (!user) return;
    setUser(await activateBugLamp(user));
  }

  async function updateNotificationSettings(settings: NotificationSettings) {
    if (!user) return;
    setNotificationSettings(settings);
    await saveNotificationSettings(user, settings);
  }

  async function closeNotification() {
    const current = notification;
    setNotification(null);
    if (user && current) await markNotificationRead(user, current.id);
  }

  async function openNotification(current: AppNotification) {
    await closeNotification();
    await openNotificationTarget(current.type, current.bugId, current.id, current.duelId);
  }

  async function openNotificationTarget(type?: string, bugId?: string, notificationId?: string, duelId?: string) {
    const currentUser = userRef.current;
    if (currentUser && notificationId) {
      await markNotificationRead(currentUser, notificationId).catch(() => undefined);
    }
    await dismissPresentedNotificationsForTarget({ bugId, duelId, notificationId, type }).catch(() => undefined);
    if (type === "trade") {
      openBugDexTrades();
      return;
    }
    if (type === "duel") {
      openBugSmashDuel(undefined, duelId);
      return;
    }
    if (type === "movement") {
      setSelectedBug(null);
      setSelectedUser(null);
      setRoute("home");
      const queuedBugIds = await claimQueuedRadarBugs().catch(() => []);
      if (queuedBugIds.length > 0) {
        await showClaimedRadarBugs(queuedBugIds);
        return;
      }
      if (currentUser) {
        const result = await claimMovementRadarBonusesForApp(currentUser.uid, movementBoostForUser(currentUser)).catch(() => null);
        if (result?.bugIds.length) await showClaimedRadarBugs(result.bugIds);
        if (result?.estimatedKm) await registerMovementKilometers(result.estimatedKm, result.estimatedWeekKm).catch(() => undefined);
      }
      return;
    }
    if (!bugId) return;
    const bug = await getBugById(bugId).catch(() => null);
    if (!bug) {
      showAlert("BugBaas", t("detail.reportMissing"));
      return;
    }
    setSelectedBug(bug);
    setRoute("detail");
  }

  function openBugDexTrades() {
    setSelectedBug(null);
    setSelectedUser(null);
    setDuelOpponent(null);
    setOpenDuelId("");
    setRoute("bugdex");
    setOpenBugDexTradeRequest((current) => current + 1);
  }

  function openBugSmashDuel(opponent?: User, duelId = "") {
    setSelectedBug(null);
    setSelectedUser(null);
    setDuelOpponent(opponent ?? null);
    setOpenDuelId(duelId);
    setDuelFullscreen(false);
    setRoute("duel");
  }

  function navigateMain(nextRoute: "home" | "realBugScan" | "duel" | "bugdex" | "leaderboard") {
    if (duelFullscreen) return;
    setSelectedBug(null);
    setSelectedUser(null);
    setDuelOpponent(null);
    setOpenDuelId("");
    setDuelFullscreen(false);
    setRoute(nextRoute);
  }

  handleBackRef.current = () => {
    if (!user || route === "home") return false;
    if (route === "detail" || route === "new") setRoute("bugs");
    else if (route === "userProfile") setRoute("leaderboard");
    else setRoute("home");
    return true;
  };

  function showHelpTour() {
    setHelpVisible(true);
  }

  function navigateHelp(routeName: "home" | "realBugScan" | "duel" | "bugdex" | "leaderboard" | "settings") {
    setSelectedBug(null);
    setSelectedUser(null);
    setRoute(routeName);
  }

  function openUserProfile(nextUser: User) {
    const currentUser = userRef.current;
    const isOwnProfile = nextUser.uid === currentUser?.uid;
    if (!isOwnProfile) {
      setSelectedUser(nextUser);
    }
    setRoute(isOwnProfile ? "profile" : "userProfile");
    void getUserById(nextUser.uid).then((freshUser) => {
      if (!freshUser) return;
      if (freshUser.uid === userRef.current?.uid) {
        const current = userRef.current;
        const mergedUser = current ? { ...current, ...freshUser, email: current.email || freshUser.email } : freshUser;
        setUser(mergedUser);
        userRef.current = mergedUser;
        return;
      }
      setSelectedUser(freshUser);
    }).catch(() => undefined);
  }

  if (authLoading) {
    return (
      <View style={styles.webStage}>
        <SafeAreaView style={styles.shell}>
          <GardenWorld route="login" />
          <View style={styles.loadingScreen}>
            <BugLoader label={t("loading.start")} size={150} />
          </View>
          <VersionToast notice={versionNotice} onDismiss={() => setVersionNotice(null)} />
        </SafeAreaView>
      </View>
    );
  }

  if (!user && startupFailed) {
    return (
      <View style={styles.webStage}>
        <SafeAreaView style={styles.shell}>
          <GardenWorld route="login" />
          <View style={styles.loadingScreen}>
            <BugLoader size={120} />
            <Text style={styles.startupTitle}>{t("startup.offlineTitle")}</Text>
            <Text style={styles.startupBody}>{t("startup.offlineBody")}</Text>
            <Pressable style={sharedStyles.button} onPress={() => retryStartupRef.current()}>
              <Text style={sharedStyles.buttonText}>{t("startup.retry")}</Text>
            </Pressable>
            <Pressable style={sharedStyles.secondaryButton} onPress={() => void handleLogout()}>
              <Text style={sharedStyles.secondaryButtonText}>{t("profile.logout")}</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.webStage}>
        <KeyboardAvoidingView behavior="padding" style={[styles.fullScreen, styles.shell]}>
          <GardenWorld route="login" />
          <LoginScreen error={authError} loading={authLoading} onGoogleSubmit={handleGoogleLogin} onSubmit={handleLogin} />
          <VersionToast notice={versionNotice} onDismiss={() => setVersionNotice(null)} />
        </KeyboardAvoidingView>
      </View>
    );
  }

  const duelRouteActive = route === "duel";
  const realBugScanRouteActive = route === "realBugScan";

  return (
    <View style={styles.webStage}>
      <SafeAreaView style={[styles.shell, duelFullscreen && styles.gameShell]}>
        <GardenWorld route={route} />
        {!duelRouteActive && !realBugScanRouteActive && <SeasonAir />}
        {!duelRouteActive && !realBugScanRouteActive && <WalkingBugsLayer onSplat={() => void handleBugSplat()} />}
        <KeyboardAvoidingView behavior="padding" style={styles.content}>
        <ScreenTransition route={route}>
        {route === "home" && (
          <HomeScreen
            movementBoost={movementBoostForUser()}
            user={user}
            onActivateBugLamp={handleActivateBugLamp}
            onMovementRadarClaimed={(bugIds) => void showClaimedRadarBugs(bugIds)}
            onNavigate={setRoute}
            onOpenBugDexWorkshop={openBugDexTrades}
            onMovementRegistered={registerMovementKilometers}
            onRewardDrop={(drop) => {
              if (drop.updatedUser) setUser(drop.updatedUser);
              showBugDexDrop(drop);
            }}
            onUserUpdated={setUser}
          />
        )}
        {route === "bugs" && (
          <BugListScreen
            onBack={() => setRoute("home")}
            onNew={() => setRoute("new")}
            onSelect={(bug) => {
              setSelectedBug(bug);
              setRoute("detail");
            }}
          />
        )}
        {route === "new" && (
          <NewBugScreen
            user={user}
            onBack={() => setRoute("bugs")}
            onSaved={(bug) => {
              void notifyNewBug(bug, user).catch(() => undefined);
              void askForPhoneNotifications(user).then((updated) => updated && setUser(updated)).catch(() => undefined);
              void refreshUser();
              if (bug.points > 0) {
                queueForegroundBug();
                if ((bug.reportType ?? "bug") === "bug") {
                  rewardGuaranteedActivity("bug_reported");
                  setSplatBonusVisible(true);
                } else {
                  rewardActivity("comment");
                }
              }
              setRoute("bugs");
            }}
          />
        )}
        {route === "detail" && selectedBug && (
          <BugDetailScreen
            bug={selectedBug}
            user={user}
            onBack={() => setRoute("bugs")}
            onOpenProfile={openUserProfile}
            onCommentAdded={(comment: BugComment) => {
              void notifyComment(selectedBug, comment, user).catch(() => undefined);
              rewardActivity("comment");
              queueForegroundBug(commentForegroundSpawnChance);
              void refreshUser();
            }}
            onBugChanged={(bug) => {
              if (selectedBug?.status !== bug.status) {
                void notifyBugUpdate(selectedBug, bug, user).catch(() => undefined);
                if (bug.status === "Gefixt") rewardBugFixed();
                else rewardActivity("status_update");
              } else if ((selectedBug?.upvoteCount ?? 0) !== (bug.upvoteCount ?? 0) && user.uid !== bug.reporterId) {
                rewardActivity("upvote_given");
                queueForegroundBug(upvoteForegroundSpawnChance);
              }
              setSelectedBug(bug);
              void refreshUser();
            }}
            onDeleted={() => {
              setSelectedBug(null);
              void refreshUser();
              setRoute("bugs");
            }}
          />
        )}
        {route === "leaderboard" && <LeaderboardScreen currentUser={user} onBack={() => setRoute("home")} onSelectUser={openUserProfile} />}
        {route === "profile" && (
          <ProfileScreen
            user={user}
            onBack={() => setRoute("home")}
            onLogout={handleLogout}
            onUpdateCharacter={handleCharacterSave}
            onUpdateDisplayName={handleDisplayNameSave}
            onCreateOrganization={handleCreateOrganization}
            onUserUpdated={setUser}
            onSelectBug={(bug) => {
              setSelectedBug(bug);
              setRoute("detail");
            }}
          />
        )}
        {route === "userProfile" && selectedUser && (
          <ProfileScreen
            user={selectedUser}
            isOwnProfile={false}
            onBack={() => setRoute("leaderboard")}
            onSelectBug={(bug) => {
              setSelectedBug(bug);
              setRoute("detail");
            }}
            onChallengeDuel={(opponent) => openBugSmashDuel(opponent)}
          />
        )}
        {route === "bugdex" && <BugDexScreen openTradeRequest={openBugDexTradeRequest} user={user} onBack={() => setRoute("home")} onUserUpdated={setUser} />}
        {route === "realBugScan" && <RealBugScanScreen user={user} onBack={() => setRoute("home")} />}
        {route === "duel" && (
          <BugSmashDuelScreen
            initialDuelId={openDuelId}
            initialOpponent={duelOpponent}
            user={user}
            onBack={() => setRoute("home")}
            onDuelAccepted={(requesterId, duelId) => notifyBugSmashDuelAccepted(requesterId, user, duelId)}
            onDuelRequest={async (recipientId, duelId) => {
              void askForPhoneNotifications(user).then((updated) => updated && setUser(updated)).catch(() => undefined);
              await notifyBugSmashDuelRequest(recipientId, user, duelId);
            }}
            onFullscreenChange={setDuelFullscreen}
            onUserUpdated={setUser}
            onRewardDrop={(drop) => {
              if (drop.updatedUser) setUser(drop.updatedUser);
              showBugDexDrop(drop);
            }}
          />
        )}
        {route === "settings" && (
          <SettingsScreen
            settings={notificationSettings}
            onBack={() => setRoute("home")}
            onChange={updateNotificationSettings}
            onHealthPermissionOpen={async () => { await requestHealthConnectPermissions(user.uid); }}
            onMovementRegistered={registerMovementKilometers}
            onShowHelp={showHelpTour}
          />
        )}
        </ScreenTransition>
        </KeyboardAvoidingView>
        {!(duelRouteActive && duelFullscreen) && <BottomNav activeRoute={route} badges={{ bugdex: requestTabBadges.trade, duel: requestTabBadges.duel }} onNavigate={navigateMain} />}
        {!duelRouteActive && <InAppNotificationToast notification={notification && !isRequestNotification(notification) ? notification : null} onClose={closeNotification} onOpen={openNotification} />}
        <ForegroundCatchBug
        catchAssist={squadBonuses().catch_assist}
        catchTimeBonus={squadBonuses().catch_time}
        enabled={foregroundBugEnabled || forcedForegroundRewardEnabled}
        forcedBugIds={pendingForegroundRewards.map((reward) => reward.bugId)}
        onCaught={(xp, bugId, rarity) => void handleForegroundBugCaught(xp, bugId, rarity)}
        onForcedBugConsumed={(bugId) => {
          const [nextReward] = pendingForegroundRewards;
          activeForegroundRewardRef.current = nextReward?.bugId === bugId ? nextReward : pendingForegroundRewards.find((reward) => reward.bugId === bugId) ?? null;
        }}
        onForcedBugMissed={(bugId) => {
          const missedReward = activeForegroundRewardRef.current?.bugId === bugId ? activeForegroundRewardRef.current : null;
          // Earned bugs stay stored and come back the next time the app opens.
          updateForegroundRewards((queue) => missedReward ? queue.filter((reward) => reward.id !== missedReward.id) : queue.filter((reward) => reward.bugId !== bugId));
          if (missedReward?.preparedDrop) offerDailyLoginBugAgain();
          activeForegroundRewardRef.current = null;
        }}
        />
        <RankUpModal tier={rankUpTier} onClose={() => setRankUpTier(null)} />
        <BadgeUnlockModal badge={badgeUnlock} onClose={closeBadgeUnlock} />
        <BugDexUnlockModal drop={bugDexDrop} busy={bugDexClaiming} onClose={closeBugDexDrop} />
        <DisplayNameModal user={user} visible={Boolean(user && user.nameSet !== true)} onSave={handleDisplayNameSave} />
        <HelpTourOverlay visible={helpVisible && user.nameSet === true} onFinish={finishHelpTour} onNavigate={navigateHelp} />
        <ChangelogModal version={changelogVersion} onClose={closeChangelog} />
        <BugSplatBonusOverlay visible={splatBonusVisible} onSkip={() => setSplatBonusVisible(false)} />
        <VersionToast notice={versionNotice} onDismiss={() => setVersionNotice(null)} />
      </SafeAreaView>
    </View>
  );
}

function currentAppVersion(): string {
  return String(Application.nativeApplicationVersion || Constants.expoConfig?.version || "");
}

function ChangelogModal({ version, onClose }: { version: string; onClose: () => void }) {
  const { t } = useI18n();
  const features = usefulChangelogByVersion[version] ?? [];
  return (
    <Modal transparent animationType="fade" visible={Boolean(version && features.length)} onRequestClose={onClose}>
      <View style={styles.changelogBackdrop}>
        <PopIn style={styles.changelogCard}>
          <Text style={styles.changelogKicker}>{t("changelog.kicker", { version })}</Text>
          <Text style={styles.changelogTitle}>{t("changelog.title")}</Text>
          <ScrollView style={styles.changelogScroll} contentContainerStyle={styles.changelogList} showsVerticalScrollIndicator={false}>
            {features.map((feature) => (
              <View key={feature.key} style={[styles.changelogItem, styles[`changelogItem${capitalizeTone(feature.tone)}`]]}>
                <View style={styles.changelogImageFrame}>
                  <Image source={feature.image} style={styles.changelogImage} resizeMode="contain" />
                </View>
                <Text style={styles.changelogText}>{t(feature.key)}</Text>
              </View>
            ))}
          </ScrollView>
          <Pressable style={styles.changelogButton} onPress={onClose}>
            <Text style={styles.changelogButtonText}>{t("common.done")}</Text>
          </Pressable>
        </PopIn>
      </View>
    </Modal>
  );
}

function capitalizeTone(tone: ChangelogFeature["tone"]): "Gold" | "Green" | "Purple" {
  if (tone === "gold") return "Gold";
  if (tone === "purple") return "Purple";
  return "Green";
}

function VersionToast({ notice, onDismiss }: { notice: VersionNotice | null; onDismiss: () => void }) {
  const { t } = useI18n();
  const openUpdate = (releaseUrl: string) => {
    void Linking.openURL(releaseUrl).then(onDismiss).catch(() => undefined);
  };
  return (
    <SlideToast item={notice} style={styles.versionToastSlot}>
      {(shown) => (
    <View accessibilityLabel={t("a11y.openLatestRelease")} style={styles.versionToast}>
      <Text style={styles.versionToastTitle}>{t("version.available")}</Text>
      <Text style={styles.versionToastText}>{t("version.tap", { version: shown.latestVersion })}</Text>
      <View style={styles.versionToastActions}>
        <Pressable style={styles.versionToastSecondaryButton} onPress={onDismiss}>
          <Text style={styles.versionToastSecondaryText}>{t("version.later")}</Text>
        </Pressable>
        <Pressable style={styles.versionToastPrimaryButton} onPress={() => openUpdate(shown.releaseUrl)}>
          <Text style={styles.versionToastPrimaryText}>{t("version.open")}</Text>
        </Pressable>
      </View>
    </View>
      )}
    </SlideToast>
  );
}

function fitnessSyncerResultFromUrl(url: string | null): "connected" | "error" | null {
  if (!url) return null;
  try {
    const result = new URL(url).searchParams.get("fitnessSyncer");
    return result === "connected" || result === "error" ? result : null;
  } catch {
    return null;
  }
}

function radarBugIdFromUrl(url: string | null): BugArtId | null {
  if (!url?.startsWith("bugbaas://radar")) return null;
  const match = url.match(/[?&]bugId=([^&]+)/);
  if (!match) return null;
  const bugId = decodeURIComponent(match[1]);
  return allBugArtIds.includes(bugId as BugArtId) ? bugId as BugArtId : null;
}

const styles = StyleSheet.create({
  webStage: {
    alignItems: "center",
    backgroundColor: "#0b3023",
    flex: 1,
    minHeight: 0,
    width: "100%"
  },
  shell: {
    flex: 1,
    maxWidth: Platform.OS === "web" ? 460 : undefined,
    minHeight: 0,
    overflow: "hidden",
    width: "100%"
  },
  gameShell: { overflow: "hidden" },
  fullScreen: {
    flex: 1,
    minHeight: 0
  },
  content: {
    flex: 1,
    minHeight: 0,
    position: "relative",
    zIndex: 1
  },
  loadingScreen: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center"
  },
  startupTitle: {
    color: "#ffffff",
    fontSize: 20,
    fontWeight: "900",
    marginTop: 18
  },
  startupBody: {
    color: "#cfe6d6",
    marginBottom: 18,
    marginTop: 6,
    paddingHorizontal: 32,
    textAlign: "center"
  },
  changelogBackdrop: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    backgroundColor: "rgba(20,51,42,0.62)",
    justifyContent: "center",
    padding: 24
  },
  changelogCard: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,208,80,0.6)",
    borderRadius: 18,
    borderWidth: 2,
    maxHeight: "86%",
    maxWidth: 460,
    padding: 18,
    width: "100%"
  },
  changelogKicker: {
    color: "#94fad1",
    fontSize: 12,
    fontWeight: "900",
    marginBottom: 6
  },
  changelogTitle: {
    color: "#ffffff",
    fontSize: 24,
    fontWeight: "900"
  },
  changelogScroll: {
    marginTop: 14,
    maxHeight: 420
  },
  changelogList: {
    gap: 10,
    paddingBottom: 2
  },
  changelogItem: {
    alignItems: "center",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    minHeight: 88,
    padding: 10
  },
  changelogItemGold: {
    backgroundColor: "rgba(59,78,41,0.94)",
    borderColor: "rgba(255,208,80,0.6)"
  },
  changelogItemGreen: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)"
  },
  changelogItemPurple: {
    backgroundColor: "rgba(35,53,76,0.94)",
    borderColor: "#b99df5"
  },
  changelogImageFrame: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    height: 68,
    justifyContent: "center",
    width: 68
  },
  changelogImage: {
    height: 58,
    width: 58
  },
  changelogText: {
    color: "#ffffff",
    flex: 1,
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 18
  },
  changelogButton: {
    alignItems: "center",
    backgroundColor: "#128255",
    borderRadius: 18,
    justifyContent: "center",
    marginTop: 18,
    minHeight: 44
  },
  changelogButtonText: {
    color: "#ffffff",
    fontWeight: "900"
  },
  versionToast: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,208,80,0.6)",
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11
  },
  versionToastSlot: {
    left: 18,
    position: "absolute",
    right: 18,
    top: 18,
    zIndex: 2000
  },
  versionToastTitle: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "900"
  },
  versionToastText: {
    color: "#d8ebcf",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 2
  },
  versionToastActions: {
    flexDirection: "row",
    gap: 8,
    justifyContent: "flex-end",
    marginTop: 10
  },
  versionToastPrimaryButton: {
    backgroundColor: "#f5c542",
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 7
  },
  versionToastPrimaryText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900"
  },
  versionToastSecondaryButton: {
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7
  },
  versionToastSecondaryText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900"
  }
});
