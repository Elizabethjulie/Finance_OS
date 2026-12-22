export type Locale = "en" | "fr";

export const SUPPORTED_LOCALES: readonly Locale[] = ["en", "fr"] as const;
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE_NAME = "finance-os-locale";

export function normalizeLocale(value?: string | null): Locale {
  if (!value) return DEFAULT_LOCALE;
  const lower = value.trim().toLowerCase();
  if (lower === "fr" || lower.startsWith("fr-")) return "fr";
  return "en";
}

export function getIntlLocale(locale: Locale): string {
  return locale === "fr" ? "fr-FR" : "en-US";
}

export interface Dictionary {
  months: readonly [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string
  ];
  common: {
    save: string;
    saving: string;
    cancel: string;
    edit: string;
    delete: string;
    add: string;
    close: string;
    back: string;
    reset: string;
    viewAll: string;
    addNew: string;
    active: string;
    total: string;
    dismiss: string;
    loading: string;
    uncategorized: string;
    baseline: string;
    languageLabel: string;
    english: string;
    french: string;
  };
  nav: {
    mainNavigation: string;
    overview: string;
    accounts: string;
    transactions: string;
    budgets: string;
    goals: string;
    insights: string;
    profileAndSettings: string;
    accountsAndWallets: string;
    transactionsLedger: string;
    budgetPlanner: string;
    goalsAndMilestones: string;
    monthlyInsights: string;
    addTransaction: string;
    searchTooltip: string;
    baseWorkspaceCurrency: string;
    changeBaseCurrency: string;
    logOut: string;
    loggingOut: string;
  };
  auth: {
    privateWorkspace: string;
    welcomeBack: string;
    loginSubtitle: string;
    emailAddress: string;
    password: string;
    showPassword: string;
    hidePassword: string;
    sessionPolicyNote: string;
    signInCta: string;
    noAccountYet: string;
    createYourAccount: string;
    accountCreatedBanner: string;
    passwordUpdatedBanner: string;
    loginSecurityFooter: string;
    createAccountTitle: string;
    inviteOnlySubtitle: string;
    signupSubtitle: string;
    inviteCodeLabel: string;
    inviteCodePlaceholder: string;
    yourNameLabel: string;
    yourNamePlaceholder: string;
    passwordPlaceholder: string;
    passwordHint: string;
    createAccountCta: string;
    alreadyHaveAccount: string;
    logInLink: string;
    signupSecurityFooter: string;
  };
  fx: {
    ariaLabel: string;
    liveFx: string;
    unavailable: string;
    convertToKes: string;
    refreshAria: string;
    convertCta: string;
  };
  dashboard: {
    goodMorning: string;
    goodAfternoon: string;
    goodEvening: string;
    defaultGreetingName: string;
    subtitle: string;
    totalNetWorth: string;
    noAccountsConnected: string;
    acrossSingleAccount: string;
    acrossMultipleAccounts: string;
    monthlyCashFlow: string;
    estVsBaseline: string;
    left: string;
    inLabel: string;
    outLabel: string;
    spentMoreThanIncome: string;
    usingBaselineHint: string;
    moneyRemainingHint: string;
    logPayday: string;
    savingsAndInvestments: string;
    mmfsAndAccts: string;
    goalsLabel: string;
    addMmfLink: string;
    goalsLink: string;
    monthlyBudgetEnvelopes: string;
    overBudget: string;
    spentOf: string;
    allocatedWord: string;
    envelopeUtilized: string;
    remainingCushion: string;
    manageEnvelopes: string;
    goalBasedBudgetPlan: string;
    noBudgetYetDescription: string;
    generateBudget: string;
    recurringIncomeBaseline: string;
    recurringIncomeSubtitle: string;
    noIncomeSources: string;
    addMonthlyIncome: string;
    monthlyTotal: string;
    perMonth: string;
    irregularBufferNote: string;
    foreignSourcesNoteSingle: string;
    foreignSourcesNotePlural: string;
    freqBiweekly: string;
    freqWeekly: string;
    freqQuarterly: string;
    freqAnnually: string;
    freqIrregular: string;
    freqMonthly: string;
    emptyTxTitle: string;
    emptyTxBody: string;
    logFirstTransaction: string;
    manageAccounts: string;
    viewMonthlyInsights: string;
    recentTransactions: string;
    deterministicLedgerTitle: string;
    deterministicLedgerBody: string;
    inspectAudits: string;
  };
  accounts: {
    eyebrow: string;
    title: string;
    subtitle: string;
    netAvailable: string;
    across: string;
    accountSingle: string;
    accountPlural: string;
    refreshing: string;
    refreshBalances: string;
    addNewAccount: string;
    refreshedNotice: string;
    bankSectionTitle: string;
    mobileSectionTitle: string;
    mmfSectionTitle: string;
    cashSectionTitle: string;
    otherSectionTitle: string;
    connectedSingle: string;
    connectedPlural: string;
    availableBalance: string;
    walletBalance: string;
    portfolioValue: string;
    countedCash: string;
    currentBalance: string;
    activeAccount: string;
    activeWallet: string;
    activeFund: string;
    activeCash: string;
    badgeSavings: string;
    badgeBank: string;
    badgeMmf: string;
    badgeInvestment: string;
  };
  transactions: {
    eyebrow: string;
    title: string;
    subtitle: string;
    inflows: string;
    outflows: string;
    netFlow: string;
    transfers: string;
    searchPlaceholder: string;
    allAccounts: string;
    allCategories: string;
    allTypes: string;
    resetFilters: string;
    colDescription: string;
    colDate: string;
    colAccount: string;
    colCategory: string;
    colType: string;
    colAmount: string;
    colActions: string;
    noMatchingTitle: string;
    categoryUpdated: string;
  };
  budgets: {
    eyebrow: string;
    title: string;
    subtitle: string;
    visualAllocator: string;
    regenerate: string;
    generateBudget: string;
    expectedIncome: string;
    totalAllocated: string;
    unallocatedBuffer: string;
    savingsTarget: string;
    putBufferToWork: string;
    overAllocatedTitle: string;
    moveToGoalMmf: string;
    adjustEnvelopes: string;
    filterAll: string;
    filterOnTrack: string;
    filterNeedsAttention: string;
    viewEditSpend: string;
    coincidesWithAllocation: string;
    previousMonth: string;
    nextMonth: string;
  };
  goals: {
    eyebrow: string;
    title: string;
    subtitle: string;
    newGoal: string;
    totalSaved: string;
    totalTarget: string;
    monthlyRequired: string;
    overallProgress: string;
    logContribution: string;
    history: string;
    archive: string;
    statusCompleted: string;
    statusAhead: string;
    statusOnTrack: string;
    statusBehind: string;
    statusOverdue: string;
    emptyTitle: string;
    emptyBody: string;
  };
  insights: {
    eyebrow: string;
    title: string;
    subtitle: string;
    analyzing: string;
    reAnalyze: string;
    generateInsights: string;
    generating: string;
    generateMonthlyInsights: string;
    zeroHallucinationTitle: string;
    zeroHallucinationBody: string;
    emptyTitlePrefix: string;
    emptyBody: string;
    badgeSavingsOpportunity: string;
    badgeSpendingAlert: string;
    badgeGoalProgress: string;
    badgeCashFlowTrend: string;
    whyButton: string;
    dismissButton: string;
    recommendedAction: string;
    auditDrawerTitle: string;
    previousMonth: string;
    nextMonth: string;
  };
  settings: {
    eyebrow: string;
    title: string;
    subtitle: string;
    memberSince: string;
    defaultCurrencyBadge: string;
    profileSectionTitle: string;
    profileSectionSubtitle: string;
    displayNameLabel: string;
    countryLabel: string;
    countryPlaceholder: string;
    defaultCurrencyLegend: string;
    displayLanguageLegend: string;
    displayLanguageHelp: string;
    saveProfile: string;
    profileSaved: string;
    nameRequired: string;
    securitySectionTitle: string;
    securitySectionSubtitle: string;
    currentPasswordLabel: string;
    newPasswordLabel: string;
    confirmPasswordLabel: string;
    passwordRuleHint: string;
    updatePassword: string;
    updatingPassword: string;
    enterCurrentPassword: string;
    passwordsDoNotMatch: string;
    passwordUpdatedRelogin: string;
    passwordUpdatedSimple: string;
    workspaceOverviewTitle: string;
    tileAccounts: string;
    tileIncome: string;
    tileGoals: string;
    tileTransactions: string;
    activeCountSuffix: string;
    sourceSingle: string;
    sourcePlural: string;
    recordedSuffix: string;
    privacyTitle: string;
    privacyBody: string;
  };
  search: {
    placeholder: string;
    quickJump: string;
    transactionsHeading: string;
    accountsHeading: string;
    goalsHeading: string;
    categoriesHeading: string;
    noResults: string;
    openFxConverter: string;
  };
  notifications: {
    title: string;
    markAllRead: string;
    emptyTitle: string;
    emptyBody: string;
    refreshAria: string;
    bellAria: string;
  };
}
