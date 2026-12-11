/**
 * X Treme HUB - Central Configuration
 * Wired with ShaggyTech Proxy APIs (CineSubz, SinhalaSub, CineVibes, Anime, & 3-Tier AI Fallback)
 */

export const XTH_CONFIG = {
  brand: {
    name: "X Treme HUB",
    tagline: "Monochrome Cinema, Sinhala Subtitles, Anime & Global Community",
    defaultAvatarFallback: "https://api.dicebear.com/9.x/initials/svg?seed=XTH"
  },

  // Supported UI Languages (English is default)
  languages: [
    { code: "en", label: "English", native: "English", dir: "ltr" },
    { code: "ta", label: "Tamil", native: "தமிழ்", dir: "ltr" },
    { code: "si", label: "Sinhala", native: "සිංහල", dir: "ltr" },
    { code: "ko", label: "Korean", native: "한국어", dir: "ltr" },
    { code: "ja", label: "Japanese", native: "日本語", dir: "ltr" },
    { code: "ar", label: "Arabic", native: "العربية", dir: "rtl" }
  ],
  defaultLanguage: "en",

  // Access Policy: Guest can browse & watch; login required for social/AI/library
  accessPolicy: {
    guestCanBrowseAndWatch: true,
    requireLoginFor: [
      "globalChat",
      "privateChat",
      "adminSupportChat",
      "friends",
      "wishlist",
      "playlists",
      "likes",
      "watchHistory",
      "leaderboardXp",
      "aiSupporter"
    ]
  },

  // AI Supporter ("X Treme AI") Limits
  aiLimits: {
    dailyMessageLimit: 10,
    maxWordsPerMessage: 60
  },

  // Messaging Quotas & Allowed Content Types
  messaging: {
    normalUserDailyPrivateLimit: 100,
    adminUnlimitedMessages: true,
    globalChatAutoJoinOnLogin: true,
    globalChatCanLeave: false,
    allowedTypes: {
      normalUser: ["text", "link", "emoji", "gif"],
      admin: ["text", "link", "photo", "emoji"]
    },
    autoClear: {
      globalChatDailyTime: "12:00",
      globalChatTimezone: "Asia/Colombo",
      privateChatRetentionDays: 14,
      adminPrivateMonitorHours: 24
    }
  },

  // Admin Support Special Thread Rules
  adminSupport: {
    id: "admin_support",
    displayName: "Admin Support",
    accent: "gold",
    allowUserBlock: false,
    allowUserUnblock: false
  },

  // Green Verification Badge Configuration
  verification: {
    badgeColor: "green",
    badgeLabel: "Verified",
    showIn: ["globalChat", "privateChat", "accountDetails"],
    supportsScheduledExpiry: true
  },

  // ShaggyTech Proxy APIs (Replace apiKey with your real key)
  apis: {
    baseUrl: "https://free.shaggytech.online/api/proxy/v1",
    apiKey: "shaggy_5236b99603ab629848f4503628d9a942",
    cacheTtlMs: 15 * 60 * 1000, // 15-minute cache to save API tokens

    // Sequential Movie Search Providers (Tries index 0 first; only calls next if 0 fails/empty)
    movieSearchProviders: [
      { name: "cinesubz", path: "/cine/search", queryParam: "q" },
      { name: "cinevibes", path: "/vibes/search", queryParam: "q" }
    ],

    // Movie Details & TV Shows by source
    movieDetailEndpoints: {
      cinesubz: "/cine/movie",
      sinhalasub: "/media/movie",
      cinevibes: "/vibes/info"
    },
    tvShowEndpoints: {
      cinesubz: "/cine/tvshow",
      sinhalasub: "/media/tvshow",
      cinevibes: "/vibes/tvshow"
    },
    episodeEndpoints: {
      cinesubz: "/cine/episode",
      cinevibes: "/vibes/episode"
    },
    downloadEndpoints: {
      cinesubz: "/cine/dl",
      sinhalasub: "/media/dl",
      cinevibes: "/vibes/dl"
    },

    // Anime Endpoints
    anime: {
      search: "/anime/search",
      info: "/anime/info",
      download: "/anime/dl"
    },

    // Sequential AI Providers (Tries Gemini -> DeepSeek -> OpenAI one at a time)
    aiProviders: [
      { name: "gemini", path: "/ai/gemini", param: "prompt" },
      { name: "deepseek", path: "/ai/deepseek", param: "text" },
      { name: "openai", path: "/ai/chat", param: "q" }
    ]
  },

  firebase: {
    apiKey: "",
    authDomain: "",
    projectId: "",
    storageBucket: "",
    messagingSenderId: "",
    appId: "",
    adminEmails: []
  }
};

export function countWords(text = "") {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function getTodayKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
