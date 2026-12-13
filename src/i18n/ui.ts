import type { Locale } from "./config";
import type {
  PricingFinderCategoryId,
  PricingFinderSizeId,
} from "../lib/pricing-finder";

export type PricingFinderText = {
  eyebrow: string;
  title: string;
  lead: string;
  categoryLegend: string;
  sizeLegend: string;
  categories: Record<PricingFinderCategoryId, { label: string; hint: string }>;
  sizes: Record<PricingFinderSizeId, { label: string; hint: string }>;
  resultTitle: string;
  resultCount: string;
  resultSummary: string;
  resultNote: string;
  resultEmpty: string;
  jump: string;
  reset: string;
  listLead: string;
};

type UiText = {
  workRelatedServices: string;
  websiteBuildTitle: string;
  websiteBuildLead: string;
  websiteSupportTitle: string;
  websiteSupportLead: string;

  supportExamplesLabel: string;
  companyInfoLabel: string;
  serviceFor: string;
  serviceDeliverables: string;
  serviceTerms: string;
  serviceFaqTitle: string;
  serviceFaqPricing: string;
  serviceFaqScope: string;
  serviceFaqProcess: string;

  purposeViewServices: string;
  purposeAll: string;
  purposeWeb: string;
  catalogCategoryWeb: string;
  purposeWork: string;
  catalogCategoryWork: string;
  purposeOperate: string;
  catalogCategoryOther: string;
  purposeAdvisory: string;
  catalogWebsite: string;
  catalogSiteHandover: string;
  catalogWebSystem: string;
  catalogInternalTool: string;
  catalogInfrastructure: string;
  catalogOwnApp: string;
  purposeWebsiteNeed: string;
  purposeAutomationNeed: string;
  purposeAdvisorNeed: string;
  purposeFeatures: string;
  purposeContact: string;
  skipToContent: string;
  officialSite: string;
  mainNavigation: string;
  mobileNavigation: string;
  footerNavigation: string;
  breadcrumbNavigation: string;
  languageSelector: string;
  contact: string;
  menu: string;
  operatedBy: string;
  home: string;
  philosophy: string;
  services: string;
  works: string;
  pricing: string;
  guide: string;
  privacy: string;
  insights: string;
  insightsEyebrow: string;
  insightsTitle: string;
  insightsLead: string;
  insightsList: string;
  insightsGuideLead: string;
  viewGuide: string;
  consultationTitle: string;
  consultationBody: string;
  technicalConsultation: string;
  published: string;
  updated: string;
  tags: string;
  tableOfContents: string;
  authorProfile: string;
  nextStepTitle: string;
  nextStepBody: string;
  layerSummary: string;
  designDomainsTitle: string;
  designDomainsLead: string;
  viewDetails: string;
  viewAllServices: string;
  viewConsultationEntry: string;
  selectedWorkTitle: string;
  selectedWorkLead: string;
  viewWorks: string;
  servicesEyebrow: string;
  chooseScopeTitle: string;
  chooseScopeLead: string;
  serviceDomainsTitle: string;
  serviceDetailsTitle: string;
  serviceDetailsLead: string;
  primaryServicesTitle: string;
  primaryServicesLead: string;
  focusedSupportTitle: string;
  focusedSupportLead: string;
  viewSupportDetails: string;
  mainItems: string;
  processTitle: string;
  processLead: string;
  consultSpecificTitle: string;
  consultSpecificBody: string;
  contactLabel: string;
  challengesLabel: string;
  scopeLabel: string;
  pricingList: string;
  technicalNotes: string;
  readTechnicalNote: string;
  relatedSupport: string;
  viewSupport: string;
  discussThis: string;
  pricingGuideTitle: string;
  pricingCheck: string;
  securityResponsibility: string;
  guideInsightsTitle: string;
  guideInsightsBody: string;
  pricingEyebrow: string;
  priceListTitle: string;
  priceListCaption: string;
  estimateTitle: string;
  estimateBody: string;
  estimateLabel: string;
  privacyEyebrow: string;
  privacyHandlingTitle: string;
  contactFormLink: string;
  worksEyebrow: string;
  casesTitle: string;
  challenge: string;
  proposal: string;
  result: string;
  caseDetails: string;
  overview: string;
  currentState: string;
  challengeAndPolicy: string;
  sustainableShape: string;
  implementationScope: string;
  supportInThisCase: string;
  similarPlatformConsultation: string;
  viewAcecoreSite: string;
  thanksTitle: string;
  thanksBody: string;
  returnHome: string;
  pricingFinder?: PricingFinderText;
};

export const ui: Record<Locale, UiText> = {
  ja: {
    workRelatedServices: "関連するサービス",
    websiteBuildTitle: "初期制作・リニューアル",
    websiteBuildLead: "新しく作る・作り直すときの制作プラン",
    websiteSupportTitle: "公開後の保守・更新",
    websiteSupportLead: "必要に応じて別契約で選ぶ月額サポート",
    supportExamplesLabel: "具体的な対応例",
    companyInfoLabel: "運営会社について",
    serviceFor: "こんなときに",
    serviceDeliverables: "主な対応",
    serviceTerms: "条件・対応範囲",
    serviceFaqTitle: "よくある質問",
    serviceFaqPricing: "費用と見積りはどのように決まりますか？",
    serviceFaqScope: "どこまで対応を頼めますか？",
    serviceFaqProcess: "どのような手順で進みますか？",

    purposeViewServices: "サービスを見る",
    purposeAll: "すべて",
    purposeWeb: "Webを整える",
    catalogCategoryWeb: "自社サイト",
    purposeWork: "仕事を効率化する",
    catalogCategoryWork: "業務効率化",
    purposeOperate: "安心して運用する",
    catalogCategoryOther: "その他の支援",
    purposeAdvisory: "総合的なIT支援",
    catalogWebsite: "WEBサイト作成",
    catalogSiteHandover: "WEBサイト引き継ぎ/改善",
    catalogWebSystem: "WEBシステム作成",
    catalogInternalTool: "社内ツールの開発",
    catalogInfrastructure: "社内インフラの整備",
    catalogOwnApp: "自社アプリ開発",
    purposeWebsiteNeed: "ホームページを作りたい・直したい",
    purposeAutomationNeed: "日々の業務を効率的にしたい",
    purposeAdvisorNeed: "ITの相談先がほしい",
    purposeFeatures: "特徴",
    purposeContact: "相談する",
    skipToContent: "本文へ移動",
    officialSite: "Acecore公式サイト",
    mainNavigation: "メインナビゲーション",
    mobileNavigation: "モバイルナビゲーション",
    footerNavigation: "フッターナビゲーション",
    breadcrumbNavigation: "パンくずナビゲーション",
    languageSelector: "言語選択",
    contact: "お問い合わせ",
    menu: "メニュー",
    operatedBy: "運営：株式会社Acecore",
    home: "ホーム",
    philosophy: "支援方針",
    services: "サービス",
    works: "実績",
    pricing: "料金の目安",
    guide: "導入ガイド",
    privacy: "プライバシー",
    insights: "技術解説",
    insightsEyebrow: "Insights / 技術解説",
    insightsTitle: "実装と運用の判断を、再利用できる知見へ。",
    insightsLead:
      "サービスや実績の背景にある設計判断を、Astro、Cloudflare、CMS、SEO、アクセシビリティなどのテーマごとに整理しています。",
    insightsList: "技術解説一覧",
    insightsGuideLead:
      "導入の考え方から整理したい場合は、導入ガイドをご覧ください。",
    viewGuide: "導入ガイドを見る",
    consultationTitle: "自社の状況に合わせて整理する。",
    consultationBody:
      "記事の構成をそのまま当てはめるのではなく、現在のサイト、運用体制、制約に合わせて必要な範囲を整理します。",
    technicalConsultation: "技術相談をする",
    published: "公開",
    updated: "更新",
    tags: "タグ",
    tableOfContents: "この記事の目次",
    authorProfile: "プロフィールを見る",
    nextStepTitle: "実装前の整理から相談できます。",
    nextStepBody:
      "現在の構成、追加したい機能、運用上の制約を確認し、必要な範囲と進め方を整理します。",
    layerSummary: "三つの設計層",
    designDomainsTitle: "画面から運用まで、ひとつの仕組みとして。",
    designDomainsLead:
      "Webは目的ではなく、業務を支える接点のひとつです。現場の流れに必要な範囲を組み合わせます。",
    viewDetails: "詳しく見る",
    viewAllServices: "設計領域をすべて見る",
    viewConsultationEntry: "相談の入口を見る",
    selectedWorkTitle: "小さな課題から、運用できる形へ。",
    selectedWorkLead:
      "課題をどう整理し、どのような仕組みにしたかを事例ごとに紹介します。",
    viewWorks: "取り組みを見る",
    servicesEyebrow: "Design domains / 設計領域",
    chooseScopeTitle: "まず、依頼したい範囲を選ぶ",
    chooseScopeLead:
      "開発そのものを任せるか、すでにある開発を公開・運用へ進めるかで、相談の入口を分けています。",
    serviceDomainsTitle: "設計領域",
    serviceDetailsTitle: "目的別の支援メニュー",
    serviceDetailsLead:
      "二つの主要サービスと、範囲を絞って依頼できる三つの支援を分けて紹介します。",
    primaryServicesTitle: "依頼の入口になる二つのサービス",
    primaryServicesLead:
      "構想から開発を任せるか、すでにある開発を公開・運用へ進めるかで選びます。",
    focusedSupportTitle: "必要な範囲に絞った支援",
    focusedSupportLead:
      "サイトの機能追加、品質改善、公開後の運用は、個別の支援メニューから選べます。",
    viewSupportDetails: "詳しい支援内容を見る",
    mainItems: "主な項目",
    processTitle: "進め方",
    processLead:
      "コミュニケーションを密にとり、常にあなたの理想に近づけていきます。",
    consultSpecificTitle: "具体的な進め方を相談する",
    consultSpecificBody:
      "業務の流れ、現在のツール、困っている点をお知らせください。",
    contactLabel: "問い合わせる",
    challengesLabel: "相談の背景",
    scopeLabel: "支援範囲",
    pricingList: "料金一覧を見る",
    technicalNotes: "技術資料",
    readTechnicalNote: "技術資料を読む ↗",
    relatedSupport: "隣接する支援内容",
    viewSupport: "支援内容を見る",
    discussThis: "この内容を相談する",
    pricingGuideTitle: "料金の目安",
    pricingCheck: "料金一覧で確認する",
    securityResponsibility: "セキュリティと責任境界",
    guideInsightsTitle: "実装判断を、技術解説で確認する。",
    guideInsightsBody:
      "Astro、Cloudflare、CMS、SEO、アクセシビリティなど、サービスや実績の背景にある判断を記事ごとに整理しています。",
    pricingEyebrow: "Engagement / 費用の目安",
    priceListTitle: "支援内容と料金",
    priceListCaption: "内容と費用の目安",
    estimateTitle: "正式な金額は要件整理後に見積ります。",
    estimateBody:
      "目的、希望時期、現在の課題、予算感があればフォームに記入してください。",
    estimateLabel: "見積りを相談する",
    privacyEyebrow: "Policy / 個人情報の取り扱い",
    privacyHandlingTitle: "取り扱いについて",
    contactFormLink: "お問い合わせフォームへ",
    worksEyebrow: "Selected work / 取り組み",
    casesTitle: "事例",
    challenge: "課題",
    proposal: "提案",
    result: "成果",
    caseDetails: "事例の詳細を見る",
    overview: "概要",
    currentState: "現在",
    challengeAndPolicy: "課題と方針",
    sustainableShape: "複雑にせず、育てられる形へ。",
    implementationScope: "実施内容",
    supportInThisCase: "この事例で扱った支援",
    similarPlatformConsultation: "同じような基盤を相談する",
    viewAcecoreSite: "Acecore公式サイトを見る",
    thanksTitle: "送信ありがとうございました",
    thanksBody: "内容を確認し、通常1〜2営業日以内に返信します。",
    returnHome: "トップへ戻る",
    pricingFinder: {
      eyebrow: "Finder / 簡易診断",
      title: "条件を選んで、該当する料金項目を探す",
      lead: "カテゴリと規模を選ぶと、料金表の中から目安になる項目を表示します。診断結果はあくまで目安で、正式なお見積りは要件の確認後に個別で行います。",
      categoryLegend: "1. 何をしたいですか？",
      sizeLegend: "2. どのくらいの規模で進めたいですか？",
      categories: {
        website: {
          label: "ホームページを新しく作りたい",
          hint: "新設：LP・コーポレートサイト・EC・デザイン",
        },
        "site-improve": {
          label: "今のホームページを改善したい",
          hint: "改良：機能追加・SEO・表示速度・アクセシビリティ・セキュリティ設定",
        },
        automation: {
          label: "業務を自動化・システム化したい",
          hint: "自動化・社内ツール・Webアプリ・基幹連携",
        },
        ai: {
          label: "AIを導入したい",
          hint: "業務改善・社内チャットボット・本導入・研修",
        },
        advisor: {
          label: "ITの相談相手・保守がほしい",
          hint: "IT顧問エンジニア・ホームページの保守と更新",
        },
        "it-environment": {
          label: "社内のPC・ネットワークを整えたい",
          hint: "LAN・Microsoft 365 / Google Workspace・端末設定",
        },
        security: {
          label: "セキュリティを確認したい",
          hint: "公開前レビュー・脆弱性診断・改善・継続支援",
        },
      },
      sizes: {
        small: {
          label: "まず小さく試したい",
          hint: "1つの課題に絞って始める",
        },
        standard: {
          label: "標準的に整えたい",
          hint: "必要な機能や範囲をひととおり整える",
        },
        large: {
          label: "本格的に作り込みたい",
          hint: "独自要件や複数部門・複数機能まで広げる",
        },
      },
      resultTitle: "該当する料金項目",
      resultCount: "{count}件の料金項目が見つかりました。",
      resultSummary: "「{category}」×「{size}」の場合の目安です。",
      resultNote:
        "金額は目安です。内容と費用は、要件の確認後に個別でお見積りします。",
      resultEmpty:
        "該当する項目が見つかりませんでした。下の料金一覧からお探しください。",
      jump: "料金表で見る",
      reset: "もう一度選ぶ",
      listLead: "すべての項目は、下の料金一覧で確認できます。",
    },
  },
  en: {
    workRelatedServices: "Related services",
    websiteBuildTitle: "Initial build and redesign",
    websiteBuildLead: "Plans for a new website or a redesign",
    websiteSupportTitle: "Maintenance and updates after launch",
    websiteSupportLead: "Optional monthly support under a separate agreement",
    supportExamplesLabel: "Examples of support",
    companyInfoLabel: "About our company",
    serviceFor: "When to choose this",
    serviceDeliverables: "What we help with",
    serviceTerms: "Terms and scope",
    serviceFaqTitle: "Frequently asked questions",
    serviceFaqPricing: "How are fees and estimates determined?",
    serviceFaqScope: "What support is included?",
    serviceFaqProcess: "How does the work proceed?",

    purposeViewServices: "View services",
    purposeAll: "All services",
    purposeWeb: "Improve your website",
    catalogCategoryWeb: "Company website",
    purposeWork: "Make work simpler",
    catalogCategoryWork: "Business efficiency",
    purposeOperate: "Keep IT running",
    catalogCategoryOther: "Other support",
    purposeAdvisory: "Comprehensive IT support",
    catalogWebsite: "Website creation",
    catalogSiteHandover: "Website handover and improvement",
    catalogWebSystem: "Web system development",
    catalogInternalTool: "Internal tool development",
    catalogInfrastructure: "Internal IT infrastructure",
    catalogOwnApp: "Business app development",
    purposeWebsiteNeed: "Create or improve a website",
    purposeAutomationNeed: "Improve day-to-day business efficiency",
    purposeAdvisorNeed: "Find an IT partner",
    purposeFeatures: "Features",
    purposeContact: "Talk to us",
    skipToContent: "Skip to content",
    officialSite: "Acecore corporate site",
    mainNavigation: "Main navigation",
    mobileNavigation: "Mobile navigation",
    footerNavigation: "Footer navigation",
    breadcrumbNavigation: "Breadcrumb navigation",
    languageSelector: "Language selector",
    contact: "Contact",
    menu: "Menu",
    operatedBy: "Operated by Acecore",
    home: "Home",
    philosophy: "Approach",
    services: "Services",
    works: "Work",
    pricing: "Pricing",
    guide: "Implementation guide",
    privacy: "Privacy",
    insights: "Insights",
    insightsEyebrow: "Insights / Technical notes",
    insightsTitle:
      "Turn implementation and operations decisions into reusable knowledge.",
    insightsLead:
      "We document the design decisions behind our services and work across Astro, Cloudflare, CMS, SEO, accessibility, and related topics.",
    insightsList: "All insights",
    insightsGuideLead:
      "For help framing an implementation, start with the implementation guide.",
    viewGuide: "View the implementation guide",
    consultationTitle: "Apply the ideas to your own situation.",
    consultationBody:
      "We adapt the scope to your current site, operating model, and constraints instead of applying an article as-is.",
    technicalConsultation: "Request a technical consultation",
    published: "Published",
    updated: "Updated",
    tags: "Tags",
    tableOfContents: "Table of contents",
    authorProfile: "View profile",
    nextStepTitle: "Start by clarifying the work before implementation.",
    nextStepBody:
      "We review your current setup, desired capabilities, and operational constraints, then define the necessary scope and approach.",
    layerSummary: "Three design layers",
    designDomainsTitle: "One system, from interface to operations.",
    designDomainsLead:
      "The web is one touchpoint that supports the work, not the goal itself. We combine only what the operational flow requires.",
    viewDetails: "View details",
    viewAllServices: "View all service areas",
    viewConsultationEntry: "Choose a consultation route",
    selectedWorkTitle:
      "From small challenges to solutions that can be sustained.",
    selectedWorkLead:
      "Each case explains how we framed the problem and shaped it into an operational system.",
    viewWorks: "View our work",
    servicesEyebrow: "Design domains / Services",
    chooseScopeTitle: "Choose the scope you want to entrust first",
    chooseScopeLead:
      "Start with commissioned development when the idea itself needs building, or advisory support when an existing build needs to reach release and operations.",
    serviceDomainsTitle: "Service areas",
    serviceDetailsTitle: "Support by objective",
    serviceDetailsLead:
      "Two primary services are separated from three focused support options.",
    primaryServicesTitle: "Two primary ways to engage us",
    primaryServicesLead:
      "Choose between entrusting development from the concept stage and advancing an existing build toward release and operations.",
    focusedSupportTitle: "Focused support for a defined scope",
    focusedSupportLead:
      "Choose focused support for site features, quality improvements, or post-launch operations.",
    viewSupportDetails: "View detailed support",
    mainItems: "Main items",
    processTitle: "Process",
    processLead:
      "We communicate closely with you to keep bringing the result closer to your vision.",
    consultSpecificTitle: "Discuss a practical way forward",
    consultSpecificBody:
      "Tell us about your workflow, current tools, and problems.",
    contactLabel: "Contact us",
    challengesLabel: "Your situation",
    scopeLabel: "Scope",
    pricingList: "View pricing",
    technicalNotes: "Technical notes",
    readTechnicalNote: "Read technical note ↗",
    relatedSupport: "Related support",
    viewSupport: "View support",
    discussThis: "Discuss this service",
    pricingGuideTitle: "Pricing guide",
    pricingCheck: "Check the pricing list",
    securityResponsibility: "Security and responsibility boundaries",
    guideInsightsTitle:
      "Review implementation decisions in our technical articles.",
    guideInsightsBody:
      "Our articles explain the decisions behind services and work across Astro, Cloudflare, CMS, SEO, accessibility, and related topics.",
    pricingEyebrow: "Engagement / Pricing guide",
    priceListTitle: "Services and pricing",
    priceListCaption: "Indicative scope and cost",
    estimateTitle: "A formal quote follows requirements clarification.",
    estimateBody:
      "Use the form to share your objective, preferred timing, current problem, and budget range.",
    estimateLabel: "Discuss an estimate",
    privacyEyebrow: "Policy / Privacy",
    privacyHandlingTitle: "How we handle personal information",
    contactFormLink: "Open the contact form",
    worksEyebrow: "Selected work / Case studies",
    casesTitle: "Case studies",
    challenge: "Challenge",
    proposal: "Proposal",
    result: "Outcome",
    caseDetails: "View case details",
    overview: "Overview",
    currentState: "Current state",
    challengeAndPolicy: "Challenge and approach",
    sustainableShape: "Keep it simple and ready to evolve.",
    implementationScope: "Implemented scope",
    supportInThisCase: "Services used in this case",
    similarPlatformConsultation: "Discuss a similar platform",
    viewAcecoreSite: "View the Acecore corporate site",
    thanksTitle: "Thank you for your message",
    thanksBody:
      "We will review it and usually respond within one or two business days.",
    returnHome: "Return home",
    pricingFinder: {
      eyebrow: "Finder / quick assessment",
      title: "Find pricing items that match your project",
      lead: "Choose a category and scope to see relevant items from the pricing table. Results are indicative. We prepare a formal quote after reviewing your requirements.",
      categoryLegend: "1. What would you like to do?",
      sizeLegend: "2. How much would you like to take on?",
      resultTitle: "Matching pricing items",
      resultCount: "Matching pricing items: {count}.",
      resultSummary: "Indicative options for “{category}” × “{size}”.",
      resultNote:
        "Prices are indicative. We’ll quote for your specific scope after reviewing the requirements.",
      resultEmpty:
        "No matching items were found. See the full pricing table below.",
      jump: "View in pricing table",
      reset: "Start over",
      listLead: "See the full pricing table below.",
      categories: {
        website: {
          label: "Build a new website",
          hint: "New projects: landing pages, company sites, online stores, and design",
        },
        "site-improve": {
          label: "Improve an existing website",
          hint: "Features, SEO, speed, accessibility, and security settings",
        },
        automation: {
          label: "Automate work or build a business system",
          hint: "Automation, internal tools, web apps, and integration with core systems",
        },
        ai: {
          label: "Adopt AI",
          hint: "Workflow improvement, internal chatbots, production rollout, and training",
        },
        advisor: {
          label: "Get IT advice or maintenance",
          hint: "IT Advisory Engineer and website maintenance and updates",
        },
        "it-environment": {
          label: "Set up office computers or networks",
          hint: "LAN, Microsoft 365 / Google Workspace, and device setup",
        },
        security: {
          label: "Check security",
          hint: "Pre-launch reviews, vulnerability assessments, fixes, and ongoing support",
        },
      },
      sizes: {
        small: {
          label: "Start small",
          hint: "Focus on 1 specific need",
        },
        standard: {
          label: "Cover the essentials",
          hint: "Put the necessary features and processes in place",
        },
        large: {
          label: "Build a more extensive solution",
          hint: "Accommodate custom requirements, several teams, or multiple features",
        },
      },
    },
  },
  "zh-cn": {
    workRelatedServices: "相关服务",
    websiteBuildTitle: "初期制作与改版",
    websiteBuildLead: "新建网站或重新设计的制作方案",
    websiteSupportTitle: "上线后的维护与更新",
    websiteSupportLead: "按需另行签约的月度支持",
    supportExamplesLabel: "具体支持示例",
    companyInfoLabel: "运营公司信息",
    serviceFor: "适合这些情况",
    serviceDeliverables: "主要支持内容",
    serviceTerms: "条件与支持范围",
    serviceFaqTitle: "常见问题",
    serviceFaqPricing: "费用和报价如何确定？",
    serviceFaqScope: "可以提供哪些支持？",
    serviceFaqProcess: "具体如何推进？",

    purposeViewServices: "查看服务",
    purposeAll: "全部",
    purposeWeb: "完善网站",
    catalogCategoryWeb: "企业网站",
    purposeWork: "提高工作效率",
    catalogCategoryWork: "业务效率提升",
    purposeOperate: "安心运营",
    catalogCategoryOther: "其他支持",
    purposeAdvisory: "综合IT支持",
    catalogWebsite: "网站建设",
    catalogSiteHandover: "网站交接与改进",
    catalogWebSystem: "Web系统开发",
    catalogInternalTool: "内部工具开发",
    catalogInfrastructure: "内部IT基础设施建设",
    catalogOwnApp: "自有应用开发",
    purposeWebsiteNeed: "创建或改进网站",
    purposeAutomationNeed: "提高日常业务效率",
    purposeAdvisorNeed: "寻找IT咨询伙伴",
    purposeFeatures: "服务特色",
    purposeContact: "咨询我们",
    skipToContent: "跳转到正文",
    officialSite: "Acecore 官方网站",
    mainNavigation: "主导航",
    mobileNavigation: "移动端导航",
    footerNavigation: "页脚导航",
    breadcrumbNavigation: "面包屑导航",
    languageSelector: "语言选择",
    contact: "联系我们",
    menu: "菜单",
    operatedBy: "运营：Acecore",
    home: "首页",
    philosophy: "支持方针",
    services: "服务",
    works: "案例",
    pricing: "价格参考",
    guide: "实施指南",
    privacy: "隐私",
    insights: "技术解读",
    insightsEyebrow: "Insights / 技术解读",
    insightsTitle: "将实施与运营判断沉淀为可复用的知识。",
    insightsLead:
      "围绕 Astro、Cloudflare、CMS、SEO、无障碍等主题，整理服务与案例背后的设计判断。",
    insightsList: "技术解读列表",
    insightsGuideLead: "如需先梳理导入思路，请查看实施指南。",
    viewGuide: "查看实施指南",
    consultationTitle: "结合贵公司的实际情况进行梳理。",
    consultationBody:
      "我们不会直接套用文章，而会依据现有网站、运营体制与约束确定所需范围。",
    technicalConsultation: "咨询技术方案",
    published: "发布",
    updated: "更新",
    tags: "标签",
    tableOfContents: "本文目录",
    authorProfile: "查看个人资料",
    nextStepTitle: "可从实施前的梳理开始咨询。",
    nextStepBody:
      "我们会确认现有架构、希望增加的功能与运营约束，再整理必要范围和推进方式。",
    layerSummary: "三个设计层",
    designDomainsTitle: "从界面到运营，作为一个整体来设计。",
    designDomainsLead:
      "Web 不是目的，而是支持业务的接点之一。我们只组合现场流程真正需要的范围。",
    viewDetails: "查看详情",
    viewAllServices: "查看全部服务领域",
    viewConsultationEntry: "查看咨询入口",
    selectedWorkTitle: "从细小课题到可持续运营的形态。",
    selectedWorkLead: "按案例介绍我们如何梳理课题并形成可持续运营的机制。",
    viewWorks: "查看案例",
    servicesEyebrow: "Design domains / 服务领域",
    chooseScopeTitle: "首先选择希望委托的范围",
    chooseScopeLead:
      "如果需要从构想开始开发，请选择开发服务；如果已有成果需要推进到发布和运营，请选择顾问支持。",
    serviceDomainsTitle: "服务领域",
    serviceDetailsTitle: "按目的选择支持",
    serviceDetailsLead: "分别介绍两项主要服务与三项可限定范围的支持。",
    primaryServicesTitle: "两种主要委托入口",
    primaryServicesLead:
      "可选择从构想开始委托开发，或将已有开发推进到发布和运营。",
    focusedSupportTitle: "聚焦必要范围的支持",
    focusedSupportLead: "网站功能、质量改善和上线后运营可从专项支持中选择。",
    viewSupportDetails: "查看详细支持",
    mainItems: "主要项目",
    processTitle: "推进方式",
    processLead: "我们与您保持密切沟通，不断让成果更接近您的理想。",
    consultSpecificTitle: "咨询具体推进方式",
    consultSpecificBody: "请告诉我们业务流程、现有工具和当前问题。",
    contactLabel: "联系我们",
    challengesLabel: "咨询背景",
    scopeLabel: "支持范围",
    pricingList: "查看价格",
    technicalNotes: "技术资料",
    readTechnicalNote: "阅读技术资料 ↗",
    relatedSupport: "相关支持",
    viewSupport: "查看支持内容",
    discussThis: "咨询此项内容",
    pricingGuideTitle: "价格参考",
    pricingCheck: "在价格列表中确认",
    securityResponsibility: "安全与责任边界",
    guideInsightsTitle: "通过技术解读确认实施判断。",
    guideInsightsBody:
      "文章按 Astro、Cloudflare、CMS、SEO、无障碍等主题整理服务与案例背后的判断。",
    pricingEyebrow: "Engagement / 价格参考",
    priceListTitle: "支持内容与价格",
    priceListCaption: "内容和费用参考",
    estimateTitle: "正式金额将在需求梳理后报价。",
    estimateBody: "请在表单中填写目标、期望时间、当前问题和预算范围。",
    estimateLabel: "咨询报价",
    privacyEyebrow: "Policy / 个人信息处理",
    privacyHandlingTitle: "处理原则",
    contactFormLink: "前往联系表单",
    worksEyebrow: "Selected work / 案例",
    casesTitle: "案例",
    challenge: "课题",
    proposal: "方案",
    result: "成果",
    caseDetails: "查看案例详情",
    overview: "概要",
    currentState: "当前状态",
    challengeAndPolicy: "课题与方针",
    sustainableShape: "保持简单，并能持续成长。",
    implementationScope: "实施内容",
    supportInThisCase: "本案例涉及的支持",
    similarPlatformConsultation: "咨询类似平台",
    viewAcecoreSite: "查看 Acecore 官方网站",
    thanksTitle: "感谢您的来信",
    thanksBody: "我们会确认内容，通常在1至2个工作日内回复。",
    returnHome: "返回首页",
    pricingFinder: {
      eyebrow: "费用筛选 / 快速匹配",
      title: "按条件查找相符的费用项目",
      lead: "选择类别和规模后，即可查看费用表中的参考项目。结果仅供参考，正式报价将在确认需求后单独提供。",
      categoryLegend: "1. 您想做什么？",
      sizeLegend: "2. 您打算做到怎样的规模？",
      resultTitle: "匹配的费用项目",
      resultCount: "找到{count}个匹配的费用项目。",
      resultSummary: "“{category}” × “{size}”的参考项目。",
      resultNote:
        "金额仅供参考。我们将在确认需求后根据内容和费用提供正式报价。",
      resultEmpty: "没有找到匹配项目。请浏览下方完整费用表。",
      jump: "在费用表中查看",
      reset: "重新选择",
      listLead: "下方完整费用表列出了所有项目。",
      categories: {
        website: {
          label: "新建网站",
          hint: "新建落地页、企业网站、电商网站与设计",
        },
        "site-improve": {
          label: "改善现有网站",
          hint: "功能扩展、SEO、速度、无障碍和安全设置",
        },
        automation: {
          label: "将业务自动化或系统化",
          hint: "自动化、内部工具、Web应用及核心系统集成",
        },
        ai: {
          label: "引入AI",
          hint: "业务改善、内部聊天机器人、正式部署和培训",
        },
        advisor: {
          label: "获得IT咨询或维护",
          hint: "IT顾问工程师及网站维护与更新",
        },
        "it-environment": {
          label: "配置内部电脑和网络",
          hint: "LAN、Microsoft 365 / Google Workspace及终端配置",
        },
        security: {
          label: "检查安全性",
          hint: "上线前审查、漏洞评估、安全改进和持续支持",
        },
      },
      sizes: {
        small: {
          label: "先小规模尝试",
          hint: "先解决1个具体问题",
        },
        standard: {
          label: "满足常规需求",
          hint: "覆盖所需的功能和范围",
        },
        large: {
          label: "建设更完整的方案",
          hint: "涵盖定制需求、多个部门或多项功能",
        },
      },
    },
  },
  es: {
    workRelatedServices: "Servicios relacionados",
    websiteBuildTitle: "Creación inicial y rediseño",
    websiteBuildLead: "Planes para crear o rediseñar un sitio web",
    websiteSupportTitle: "Mantenimiento y actualizaciones tras el lanzamiento",
    websiteSupportLead:
      "Soporte mensual opcional mediante un contrato independiente",
    supportExamplesLabel: "Ejemplos de asistencia",
    companyInfoLabel: "Sobre la empresa",
    serviceFor: "Cuándo elegirlo",
    serviceDeliverables: "En qué ayudamos",
    serviceTerms: "Condiciones y alcance",
    serviceFaqTitle: "Preguntas frecuentes",
    serviceFaqPricing: "¿Cómo se calculan los precios y presupuestos?",
    serviceFaqScope: "¿Qué asistencia está incluida?",
    serviceFaqProcess: "¿Cómo se desarrolla el trabajo?",

    purposeViewServices: "Ver servicios",
    purposeAll: "Todos",
    purposeWeb: "Mejorar la web",
    catalogCategoryWeb: "Sitio web de empresa",
    purposeWork: "Simplificar el trabajo",
    catalogCategoryWork: "Eficiencia operativa",
    purposeOperate: "Operar con tranquilidad",
    catalogCategoryOther: "Otros servicios",
    purposeAdvisory: "Soporte integral de TI",
    catalogWebsite: "Creación de sitios web",
    catalogSiteHandover: "Traspaso y mejora de sitios web",
    catalogWebSystem: "Desarrollo de sistemas web",
    catalogInternalTool: "Desarrollo de herramientas internas",
    catalogInfrastructure: "Infraestructura informática interna",
    catalogOwnApp: "Desarrollo de aplicaciones propias",
    purposeWebsiteNeed: "Crear o mejorar una web",
    purposeAutomationNeed: "Mejorar la eficiencia del trabajo diario",
    purposeAdvisorNeed: "Encontrar apoyo informático",
    purposeFeatures: "Características",
    purposeContact: "Consultar",
    skipToContent: "Ir al contenido",
    officialSite: "Sitio corporativo de Acecore",
    mainNavigation: "Navegación principal",
    mobileNavigation: "Navegación móvil",
    footerNavigation: "Navegación del pie",
    breadcrumbNavigation: "Navegación de migas de pan",
    languageSelector: "Selector de idioma",
    contact: "Contacto",
    menu: "Menú",
    operatedBy: "Operado por Acecore",
    home: "Inicio",
    philosophy: "Enfoque",
    services: "Servicios",
    works: "Proyectos",
    pricing: "Precios",
    guide: "Guía de implementación",
    privacy: "Privacidad",
    insights: "Artículos técnicos",
    insightsEyebrow: "Insights / Artículos técnicos",
    insightsTitle:
      "Convertimos decisiones de implementación y operación en conocimiento reutilizable.",
    insightsLead:
      "Documentamos las decisiones de diseño detrás de nuestros servicios y proyectos sobre Astro, Cloudflare, CMS, SEO y accesibilidad.",
    insightsList: "Todos los artículos",
    insightsGuideLead:
      "Para ordenar primero el enfoque, consulta la guía de implementación.",
    viewGuide: "Ver la guía de implementación",
    consultationTitle: "Adáptalo a la situación de tu organización.",
    consultationBody:
      "Ajustamos el alcance al sitio, la operación y las restricciones actuales en lugar de aplicar el artículo sin cambios.",
    technicalConsultation: "Solicitar una consulta técnica",
    published: "Publicado",
    updated: "Actualizado",
    tags: "Etiquetas",
    tableOfContents: "Contenido",
    authorProfile: "Ver perfil",
    nextStepTitle: "Aclaremos el trabajo antes de implementar.",
    nextStepBody:
      "Revisamos la configuración actual, las funciones deseadas y las restricciones operativas para definir el alcance y el enfoque.",
    layerSummary: "Tres capas de diseño",
    designDomainsTitle:
      "Un solo sistema, desde la interfaz hasta la operación.",
    designDomainsLead:
      "La web es un punto de contacto que apoya el trabajo, no el objetivo. Combinamos solo lo que requiere el flujo operativo.",
    viewDetails: "Ver detalles",
    viewAllServices: "Ver todas las áreas",
    viewConsultationEntry: "Elegir una vía de consulta",
    selectedWorkTitle: "De pequeños retos a soluciones que se pueden sostener.",
    selectedWorkLead:
      "Cada caso muestra cómo ordenamos el problema y lo convertimos en un sistema que puede mantenerse.",
    viewWorks: "Ver proyectos",
    servicesEyebrow: "Design domains / Servicios",
    chooseScopeTitle: "Elige primero el alcance que deseas confiar",
    chooseScopeLead:
      "Encarga el desarrollo desde la idea o elige asesoría para llevar un desarrollo existente a publicación y operación.",
    serviceDomainsTitle: "Áreas de servicio",
    serviceDetailsTitle: "Apoyo según el objetivo",
    serviceDetailsLead:
      "Separamos dos servicios principales de tres opciones de apoyo específico.",
    primaryServicesTitle: "Dos formas principales de trabajar con nosotros",
    primaryServicesLead:
      "Elige entre encargar el desarrollo desde el concepto o avanzar un desarrollo existente hacia la publicación y operación.",
    focusedSupportTitle: "Apoyo centrado en un alcance definido",
    focusedSupportLead:
      "Elige apoyo específico para funciones, calidad u operación posterior al lanzamiento.",
    viewSupportDetails: "Ver apoyo detallado",
    mainItems: "Elementos principales",
    processTitle: "Proceso",
    processLead:
      "Mantenemos una comunicación cercana para acercarnos continuamente a tu visión.",
    consultSpecificTitle: "Consultar una forma concreta de avanzar",
    consultSpecificBody:
      "Cuéntanos tu flujo de trabajo, herramientas actuales y dificultades.",
    contactLabel: "Contactar",
    challengesLabel: "Situación",
    scopeLabel: "Alcance",
    pricingList: "Ver precios",
    technicalNotes: "Notas técnicas",
    readTechnicalNote: "Leer nota técnica ↗",
    relatedSupport: "Apoyo relacionado",
    viewSupport: "Ver apoyo",
    discussThis: "Consultar este servicio",
    pricingGuideTitle: "Precios orientativos",
    pricingCheck: "Consultar la lista de precios",
    securityResponsibility: "Seguridad y límites de responsabilidad",
    guideInsightsTitle:
      "Revisa las decisiones de implementación en nuestros artículos.",
    guideInsightsBody:
      "Los artículos explican las decisiones detrás de servicios y proyectos sobre Astro, Cloudflare, CMS, SEO y accesibilidad.",
    pricingEyebrow: "Engagement / Precios",
    priceListTitle: "Servicios y precios",
    priceListCaption: "Alcance y coste orientativos",
    estimateTitle:
      "La propuesta formal se prepara después de aclarar los requisitos.",
    estimateBody:
      "Indica en el formulario el objetivo, el plazo deseado, el problema actual y el presupuesto.",
    estimateLabel: "Consultar un presupuesto",
    privacyEyebrow: "Policy / Privacidad",
    privacyHandlingTitle: "Tratamiento de datos personales",
    contactFormLink: "Abrir el formulario de contacto",
    worksEyebrow: "Selected work / Proyectos",
    casesTitle: "Casos",
    challenge: "Reto",
    proposal: "Propuesta",
    result: "Resultado",
    caseDetails: "Ver detalles del caso",
    overview: "Resumen",
    currentState: "Estado actual",
    challengeAndPolicy: "Reto y enfoque",
    sustainableShape: "Mantenerlo simple y preparado para crecer.",
    implementationScope: "Alcance implementado",
    supportInThisCase: "Servicios utilizados en este caso",
    similarPlatformConsultation: "Consultar una plataforma similar",
    viewAcecoreSite: "Ver el sitio corporativo de Acecore",
    thanksTitle: "Gracias por tu mensaje",
    thanksBody:
      "Lo revisaremos y normalmente responderemos en uno o dos días laborables.",
    returnHome: "Volver al inicio",
    pricingFinder: {
      eyebrow: "Buscador / consulta rápida",
      title: "Encuentre los precios que se ajustan a su proyecto",
      lead: "Elija una categoría y un alcance para ver las opciones pertinentes de la tabla de precios. Los resultados son orientativos. Prepararemos un presupuesto formal tras revisar sus necesidades.",
      categoryLegend: "1. ¿Qué quiere hacer?",
      sizeLegend: "2. ¿Qué alcance le gustaría dar al proyecto?",
      resultTitle: "Conceptos de precio que coinciden",
      resultCount: "Conceptos de precio encontrados: {count}.",
      resultSummary: "Opciones orientativas para «{category}» × «{size}».",
      resultNote:
        "Los importes son orientativos. Tras revisar los requisitos, prepararemos un presupuesto individual para el alcance y el coste.",
      resultEmpty:
        "No encontramos conceptos que coincidan. Consulte la tabla completa de precios más abajo.",
      jump: "Ver en la tabla de precios",
      reset: "Empezar de nuevo",
      listLead: "La tabla de precios completa figura más abajo.",
      categories: {
        website: {
          label: "Crear un sitio web nuevo",
          hint: "Páginas de destino, sitios corporativos, comercio electrónico y diseño",
        },
        "site-improve": {
          label: "Mejorar un sitio web existente",
          hint: "Nuevas funciones, SEO, velocidad, accesibilidad y configuración de seguridad",
        },
        automation: {
          label: "Automatizar tareas o crear un sistema empresarial",
          hint: "Automatización, herramientas internas, aplicaciones web e integración con sistemas centrales",
        },
        ai: {
          label: "Incorporar AI",
          hint: "Mejora de procesos, chatbots internos, puesta en producción y formación",
        },
        advisor: {
          label: "Recibir asesoría de TI o mantenimiento",
          hint: "Asesoría de TI por un ingeniero, mantenimiento y actualización web",
        },
        "it-environment": {
          label: "Configurar los equipos y la red de la oficina",
          hint: "LAN, Microsoft 365 / Google Workspace y configuración de dispositivos",
        },
        security: {
          label: "Revisar la seguridad",
          hint: "Revisión antes del lanzamiento, evaluación de vulnerabilidades, correcciones y soporte continuo",
        },
      },
      sizes: {
        small: {
          label: "Empezar a pequeña escala",
          hint: "Centrarse en 1 necesidad concreta",
        },
        standard: {
          label: "Cubrir lo esencial",
          hint: "Preparar las funciones y el alcance necesarios",
        },
        large: {
          label: "Desarrollar una solución más completa",
          hint: "Incluir requisitos a medida, varios departamentos o distintas funciones",
        },
      },
    },
  },
  pt: {
    workRelatedServices: "Serviços relacionados",
    websiteBuildTitle: "Criação inicial e reformulação",
    websiteBuildLead: "Planos para criar ou reformular um site",
    websiteSupportTitle: "Manutenção e atualizações após o lançamento",
    websiteSupportLead: "Suporte mensal opcional com contrato separado",
    supportExamplesLabel: "Exemplos de suporte",
    companyInfoLabel: "Sobre a empresa",
    serviceFor: "Quando escolher",
    serviceDeliverables: "Como ajudamos",
    serviceTerms: "Condições e escopo",
    serviceFaqTitle: "Perguntas frequentes",
    serviceFaqPricing: "Como são definidos os preços e orçamentos?",
    serviceFaqScope: "Qual suporte está incluído?",
    serviceFaqProcess: "Como o trabalho é conduzido?",

    purposeViewServices: "Ver serviços",
    purposeAll: "Todos",
    purposeWeb: "Melhorar o site",
    catalogCategoryWeb: "Site da empresa",
    purposeWork: "Simplificar o trabalho",
    catalogCategoryWork: "Eficiência operacional",
    purposeOperate: "Operar com segurança",
    catalogCategoryOther: "Outros serviços",
    purposeAdvisory: "Suporte completo de TI",
    catalogWebsite: "Criação de sites",
    catalogSiteHandover: "Transferência e melhoria de sites",
    catalogWebSystem: "Desenvolvimento de sistemas web",
    catalogInternalTool: "Desenvolvimento de ferramentas internas",
    catalogInfrastructure: "Infraestrutura interna de TI",
    catalogOwnApp: "Desenvolvimento de aplicativos próprios",
    purposeWebsiteNeed: "Criar ou melhorar um site",
    purposeAutomationNeed: "Melhorar a eficiência do trabalho diário",
    purposeAdvisorNeed: "Encontrar apoio de TI",
    purposeFeatures: "Características",
    purposeContact: "Fale conosco",
    skipToContent: "Ir para o conteúdo",
    officialSite: "Site institucional da Acecore",
    mainNavigation: "Navegação principal",
    mobileNavigation: "Navegação móvel",
    footerNavigation: "Navegação do rodapé",
    breadcrumbNavigation: "Navegação estrutural",
    languageSelector: "Seletor de idioma",
    contact: "Contato",
    menu: "Menu",
    operatedBy: "Operado pela Acecore",
    home: "Início",
    philosophy: "Abordagem",
    services: "Serviços",
    works: "Projetos",
    pricing: "Preços",
    guide: "Guia de implementação",
    privacy: "Privacidade",
    insights: "Artigos técnicos",
    insightsEyebrow: "Insights / Artigos técnicos",
    insightsTitle:
      "Transformamos decisões de implementação e operação em conhecimento reutilizável.",
    insightsLead:
      "Documentamos as decisões de projeto por trás dos serviços e trabalhos em Astro, Cloudflare, CMS, SEO e acessibilidade.",
    insightsList: "Todos os artigos",
    insightsGuideLead:
      "Para organizar primeiro a abordagem, consulte o guia de implementação.",
    viewGuide: "Ver o guia de implementação",
    consultationTitle: "Adapte as ideias à realidade da sua organização.",
    consultationBody:
      "Ajustamos o escopo ao site, à operação e às restrições atuais, sem aplicar o artigo de forma literal.",
    technicalConsultation: "Solicitar consultoria técnica",
    published: "Publicado",
    updated: "Atualizado",
    tags: "Tags",
    tableOfContents: "Sumário",
    authorProfile: "Ver perfil",
    nextStepTitle: "Comece esclarecendo o trabalho antes da implementação.",
    nextStepBody:
      "Analisamos a estrutura atual, as funções desejadas e as restrições operacionais para definir escopo e abordagem.",
    layerSummary: "Três camadas de design",
    designDomainsTitle: "Um único sistema, da interface à operação.",
    designDomainsLead:
      "A web é um ponto de contato que apoia o trabalho, não o objetivo. Combinamos apenas o necessário para o fluxo operacional.",
    viewDetails: "Ver detalhes",
    viewAllServices: "Ver todas as áreas",
    viewConsultationEntry: "Escolher uma rota de consulta",
    selectedWorkTitle:
      "De pequenos desafios a soluções que podem ser sustentadas.",
    selectedWorkLead:
      "Cada caso mostra como organizamos o problema e o transformamos em um sistema sustentável.",
    viewWorks: "Ver projetos",
    servicesEyebrow: "Design domains / Serviços",
    chooseScopeTitle: "Escolha primeiro o escopo que deseja confiar",
    chooseScopeLead:
      "Contrate o desenvolvimento desde a ideia ou escolha consultoria para levar um desenvolvimento existente à publicação e operação.",
    serviceDomainsTitle: "Áreas de serviço",
    serviceDetailsTitle: "Suporte por objetivo",
    serviceDetailsLead:
      "Separamos dois serviços principais de três opções de suporte focado.",
    primaryServicesTitle: "Duas formas principais de trabalhar conosco",
    primaryServicesLead:
      "Escolha entre confiar o desenvolvimento desde o conceito ou avançar uma solução existente até publicação e operação.",
    focusedSupportTitle: "Suporte focado em um escopo definido",
    focusedSupportLead:
      "Escolha suporte específico para funções, qualidade ou operação pós-lançamento.",
    viewSupportDetails: "Ver suporte detalhado",
    mainItems: "Itens principais",
    processTitle: "Processo",
    processLead:
      "Mantemos uma comunicação próxima para aproximar o resultado continuamente da sua visão.",
    consultSpecificTitle: "Discutir uma forma prática de avançar",
    consultSpecificBody:
      "Conte-nos sobre o fluxo de trabalho, as ferramentas e os problemas atuais.",
    contactLabel: "Entrar em contato",
    challengesLabel: "Contexto",
    scopeLabel: "Escopo",
    pricingList: "Ver preços",
    technicalNotes: "Notas técnicas",
    readTechnicalNote: "Ler nota técnica ↗",
    relatedSupport: "Suporte relacionado",
    viewSupport: "Ver suporte",
    discussThis: "Consultar este serviço",
    pricingGuideTitle: "Referência de preços",
    pricingCheck: "Consultar a lista de preços",
    securityResponsibility: "Segurança e limites de responsabilidade",
    guideInsightsTitle:
      "Confira decisões de implementação nos artigos técnicos.",
    guideInsightsBody:
      "Os artigos explicam as decisões por trás dos serviços e projetos em Astro, Cloudflare, CMS, SEO e acessibilidade.",
    pricingEyebrow: "Engagement / Preços",
    priceListTitle: "Serviços e preços",
    priceListCaption: "Escopo e custo indicativos",
    estimateTitle:
      "O orçamento formal é preparado após o levantamento dos requisitos.",
    estimateBody:
      "Informe no formulário o objetivo, prazo desejado, problema atual e faixa de orçamento.",
    estimateLabel: "Consultar um orçamento",
    privacyEyebrow: "Policy / Privacidade",
    privacyHandlingTitle: "Tratamento de dados pessoais",
    contactFormLink: "Abrir o formulário de contato",
    worksEyebrow: "Selected work / Projetos",
    casesTitle: "Casos",
    challenge: "Desafio",
    proposal: "Proposta",
    result: "Resultado",
    caseDetails: "Ver detalhes do caso",
    overview: "Visão geral",
    currentState: "Estado atual",
    challengeAndPolicy: "Desafio e abordagem",
    sustainableShape: "Manter simples e pronto para evoluir.",
    implementationScope: "Escopo implementado",
    supportInThisCase: "Serviços usados neste caso",
    similarPlatformConsultation: "Consultar uma plataforma semelhante",
    viewAcecoreSite: "Ver o site institucional da Acecore",
    thanksTitle: "Obrigado pela mensagem",
    thanksBody:
      "Vamos analisá-la e normalmente responderemos em um ou dois dias úteis.",
    returnHome: "Voltar ao início",
    pricingFinder: {
      eyebrow: "Busca de preços / consulta rápida",
      title: "Encontre os preços que se encaixam no seu projeto",
      lead: "Escolha uma categoria e um escopo para ver itens relevantes da tabela de preços. Os resultados são estimativas. Preparamos um orçamento formal após analisar os requisitos.",
      categoryLegend: "1. O que você quer fazer?",
      sizeLegend: "2. Qual é o porte do projeto?",
      resultTitle: "Itens de preço correspondentes",
      resultCount: "Itens de preço encontrados: {count}.",
      resultSummary: "Opções indicativas para “{category}” × “{size}”.",
      resultNote:
        "Os valores são estimativas. Após analisar os requisitos, preparamos um orçamento de acordo com o escopo.",
      resultEmpty:
        "Não encontramos itens correspondentes. Consulte a tabela completa de preços abaixo.",
      jump: "Ver na tabela de preços",
      reset: "Recomeçar",
      listLead: "Veja todos os itens na tabela de preços abaixo.",
      categories: {
        website: {
          label: "Criar um site novo",
          hint: "Páginas de destino, sites corporativos, lojas virtuais e design",
        },
        "site-improve": {
          label: "Melhorar um site existente",
          hint: "Novas funções, SEO, velocidade, acessibilidade e configurações de segurança",
        },
        automation: {
          label: "Automatizar o trabalho ou criar um sistema empresarial",
          hint: "Automação, ferramentas internas, aplicativos web e integração com sistemas centrais",
        },
        ai: {
          label: "Adotar AI",
          hint: "Melhoria de processos, chatbots internos, implantação em produção e treinamento",
        },
        advisor: {
          label: "Receber orientação de TI ou manutenção",
          hint: "Assessoria com engenheiro de TI, manutenção e atualização de sites",
        },
        "it-environment": {
          label: "Configurar computadores e redes da empresa",
          hint: "LAN, Microsoft 365 / Google Workspace e configuração de dispositivos",
        },
        security: {
          label: "Avaliar a segurança",
          hint: "Revisão antes da publicação, testes de vulnerabilidade, correções e suporte contínuo",
        },
      },
      sizes: {
        small: {
          label: "Começar pequeno",
          hint: "Focar em 1 necessidade específica",
        },
        standard: {
          label: "Cobrir o essencial",
          hint: "Preparar as funções e o escopo necessários",
        },
        large: {
          label: "Construir uma solução mais completa",
          hint: "Atender a requisitos personalizados, vários departamentos ou múltiplas funções",
        },
      },
    },
  },
  fr: {
    workRelatedServices: "Services associés",
    websiteBuildTitle: "Création initiale et refonte",
    websiteBuildLead: "Formules pour créer ou refondre un site",
    websiteSupportTitle: "Maintenance et mises à jour après le lancement",
    websiteSupportLead:
      "Accompagnement mensuel facultatif avec un contrat distinct",
    supportExamplesLabel: "Exemples d’accompagnement",
    companyInfoLabel: "Notre entreprise",
    serviceFor: "Quand choisir ce service",
    serviceDeliverables: "Notre accompagnement",
    serviceTerms: "Conditions et périmètre",
    serviceFaqTitle: "Questions fréquentes",
    serviceFaqPricing: "Comment les tarifs et devis sont-ils établis ?",
    serviceFaqScope: "Quel accompagnement est inclus ?",
    serviceFaqProcess: "Comment se déroule le travail ?",

    purposeViewServices: "Voir les services",
    purposeAll: "Tous",
    purposeWeb: "Améliorer votre site",
    catalogCategoryWeb: "Site de l’entreprise",
    purposeWork: "Simplifier le travail",
    catalogCategoryWork: "Efficacité opérationnelle",
    purposeOperate: "Assurer le fonctionnement",
    catalogCategoryOther: "Autres accompagnements",
    purposeAdvisory: "Accompagnement informatique global",
    catalogWebsite: "Création de sites web",
    catalogSiteHandover: "Reprise et amélioration de sites web",
    catalogWebSystem: "Développement de systèmes web",
    catalogInternalTool: "Développement d’outils internes",
    catalogInfrastructure: "Infrastructure informatique interne",
    catalogOwnApp: "Développement d’applications métier",
    purposeWebsiteNeed: "Créer ou améliorer un site",
    purposeAutomationNeed: "Améliorer l’efficacité du travail quotidien",
    purposeAdvisorNeed: "Trouver un partenaire informatique",
    purposeFeatures: "Points forts",
    purposeContact: "Nous contacter",
    skipToContent: "Aller au contenu",
    officialSite: "Site institutionnel Acecore",
    mainNavigation: "Navigation principale",
    mobileNavigation: "Navigation mobile",
    footerNavigation: "Navigation du pied de page",
    breadcrumbNavigation: "Fil d’Ariane",
    languageSelector: "Sélecteur de langue",
    contact: "Contact",
    menu: "Menu",
    operatedBy: "Exploité par Acecore",
    home: "Accueil",
    philosophy: "Approche",
    services: "Services",
    works: "Réalisations",
    pricing: "Tarifs",
    guide: "Guide de mise en œuvre",
    privacy: "Confidentialité",
    insights: "Articles techniques",
    insightsEyebrow: "Insights / Articles techniques",
    insightsTitle:
      "Transformer les décisions de mise en œuvre et d’exploitation en connaissances réutilisables.",
    insightsLead:
      "Nous documentons les choix de conception derrière nos services et réalisations autour d’Astro, Cloudflare, CMS, SEO et accessibilité.",
    insightsList: "Tous les articles",
    insightsGuideLead:
      "Pour cadrer d’abord votre démarche, consultez le guide de mise en œuvre.",
    viewGuide: "Voir le guide de mise en œuvre",
    consultationTitle: "Adapter les idées à votre propre contexte.",
    consultationBody:
      "Nous ajustons le périmètre au site, à l’organisation et aux contraintes existantes plutôt que d’appliquer l’article tel quel.",
    technicalConsultation: "Demander une consultation technique",
    published: "Publié",
    updated: "Mis à jour",
    tags: "Tags",
    tableOfContents: "Sommaire",
    authorProfile: "Voir le profil",
    nextStepTitle: "Commencez par cadrer le travail avant la mise en œuvre.",
    nextStepBody:
      "Nous examinons l’architecture actuelle, les fonctions souhaitées et les contraintes d’exploitation afin de définir le périmètre et l’approche.",
    layerSummary: "Trois couches de conception",
    designDomainsTitle: "Un seul système, de l’interface à l’exploitation.",
    designDomainsLead:
      "Le web est un point de contact au service du travail, pas une finalité. Nous combinons uniquement ce qu’exige le flux opérationnel.",
    viewDetails: "Voir le détail",
    viewAllServices: "Voir tous les domaines",
    viewConsultationEntry: "Choisir un point d’entrée",
    selectedWorkTitle: "Des petits enjeux à des solutions durables.",
    selectedWorkLead:
      "Chaque cas montre comment nous cadrons le problème et le transformons en système durable.",
    viewWorks: "Voir les réalisations",
    servicesEyebrow: "Design domains / Services",
    chooseScopeTitle: "Choisissez d’abord le périmètre à nous confier",
    chooseScopeLead:
      "Confiez-nous le développement dès l’idée, ou choisissez le conseil pour amener un développement existant jusqu’à la mise en ligne et l’exploitation.",
    serviceDomainsTitle: "Domaines de service",
    serviceDetailsTitle: "Accompagnement par objectif",
    serviceDetailsLead:
      "Deux services principaux sont séparés de trois accompagnements ciblés.",
    primaryServicesTitle: "Deux façons principales de travailler avec nous",
    primaryServicesLead:
      "Choisissez entre le développement depuis le concept et l’accompagnement d’un existant vers la publication et l’exploitation.",
    focusedSupportTitle: "Accompagnement ciblé sur un périmètre défini",
    focusedSupportLead:
      "Choisissez un soutien spécifique pour les fonctions, la qualité ou l’exploitation après lancement.",
    viewSupportDetails: "Voir l’accompagnement détaillé",
    mainItems: "Éléments principaux",
    processTitle: "Déroulement",
    processLead:
      "Nous échangeons étroitement avec vous pour rapprocher constamment le résultat de votre vision.",
    consultSpecificTitle: "Discuter d’une démarche concrète",
    consultSpecificBody:
      "Présentez-nous votre flux de travail, vos outils et vos difficultés.",
    contactLabel: "Nous contacter",
    challengesLabel: "Contexte",
    scopeLabel: "Périmètre",
    pricingList: "Voir les tarifs",
    technicalNotes: "Notes techniques",
    readTechnicalNote: "Lire la note technique ↗",
    relatedSupport: "Accompagnements associés",
    viewSupport: "Voir l’accompagnement",
    discussThis: "Discuter de ce service",
    pricingGuideTitle: "Repères tarifaires",
    pricingCheck: "Consulter la liste des tarifs",
    securityResponsibility: "Sécurité et limites de responsabilité",
    guideInsightsTitle:
      "Retrouvez les décisions de mise en œuvre dans nos articles.",
    guideInsightsBody:
      "Les articles expliquent les choix derrière nos services et réalisations autour d’Astro, Cloudflare, CMS, SEO et accessibilité.",
    pricingEyebrow: "Engagement / Tarifs",
    priceListTitle: "Services et tarifs",
    priceListCaption: "Périmètre et coût indicatifs",
    estimateTitle:
      "Le devis définitif est établi après le cadrage des besoins.",
    estimateBody:
      "Indiquez dans le formulaire l’objectif, le calendrier souhaité, le problème actuel et le budget.",
    estimateLabel: "Discuter d’un devis",
    privacyEyebrow: "Policy / Confidentialité",
    privacyHandlingTitle: "Traitement des données personnelles",
    contactFormLink: "Ouvrir le formulaire de contact",
    worksEyebrow: "Selected work / Réalisations",
    casesTitle: "Études de cas",
    challenge: "Enjeu",
    proposal: "Proposition",
    result: "Résultat",
    caseDetails: "Voir le détail du cas",
    overview: "Vue d’ensemble",
    currentState: "État actuel",
    challengeAndPolicy: "Enjeu et approche",
    sustainableShape: "Rester simple et prêt à évoluer.",
    implementationScope: "Périmètre réalisé",
    supportInThisCase: "Services mobilisés dans ce cas",
    similarPlatformConsultation: "Discuter d’une plateforme similaire",
    viewAcecoreSite: "Voir le site institutionnel Acecore",
    thanksTitle: "Merci pour votre message",
    thanksBody:
      "Nous l’examinerons et répondrons généralement sous un à deux jours ouvrés.",
    returnHome: "Retour à l’accueil",
    pricingFinder: {
      eyebrow: "Recherche de prix / estimation rapide",
      title: "Trouvez les tarifs adaptés à votre projet",
      lead: "Choisissez une catégorie et un périmètre pour consulter les postes correspondants dans le tableau des tarifs. Les résultats sont indicatifs. Un devis est établi après examen de vos besoins.",
      categoryLegend: "1. Que souhaitez-vous faire ?",
      sizeLegend: "2. Quelle ampleur souhaitez-vous donner au projet ?",
      resultTitle: "Postes tarifaires correspondants",
      resultCount: "Nombre de postes tarifaires trouvés : {count}.",
      resultSummary: "Options indicatives pour « {category} » × « {size} ».",
      resultNote:
        "Les montants sont indicatifs. Nous établissons un devis adapté au périmètre après examen des besoins.",
      resultEmpty:
        "Aucun poste correspondant. Consultez le tableau complet des tarifs ci-dessous.",
      jump: "Voir dans le tableau des tarifs",
      reset: "Recommencer",
      listLead:
        "Consultez tous les postes dans le tableau des tarifs ci-dessous.",
      categories: {
        website: {
          label: "Créer un site web",
          hint: "Pages de destination, sites d’entreprise, boutiques en ligne et conception",
        },
        "site-improve": {
          label: "Améliorer un site existant",
          hint: "Fonctionnalités, SEO, vitesse, accessibilité et réglages de sécurité",
        },
        automation: {
          label: "Automatiser des tâches ou créer un système métier",
          hint: "Automatisation, outils internes, applications web et intégration aux systèmes centraux",
        },
        ai: {
          label: "Adopter l’AI",
          hint: "Amélioration des processus, chatbots internes, mise en production et formation",
        },
        advisor: {
          label: "Bénéficier de conseils IT ou de maintenance",
          hint: "Ingénieur-conseil IT, maintenance et mises à jour de sites web",
        },
        "it-environment": {
          label: "Configurer les ordinateurs et le réseau de l’entreprise",
          hint: "LAN, Microsoft 365 / Google Workspace et configuration des appareils",
        },
        security: {
          label: "Évaluer la sécurité",
          hint: "Revue avant publication, évaluation des vulnérabilités, corrections et accompagnement continu",
        },
      },
      sizes: {
        small: {
          label: "Commencer à petite échelle",
          hint: "Se concentrer sur 1 besoin précis",
        },
        standard: {
          label: "Couvrir l’essentiel",
          hint: "Mettre en place les fonctions et le périmètre nécessaires",
        },
        large: {
          label: "Mettre en place une solution plus complète",
          hint: "Couvrir des besoins sur mesure, plusieurs équipes ou plusieurs fonctionnalités",
        },
      },
    },
  },
  ko: {
    workRelatedServices: "관련 서비스",
    websiteBuildTitle: "신규 제작 및 리뉴얼",
    websiteBuildLead: "새 사이트 제작 또는 리뉴얼을 위한 플랜",
    websiteSupportTitle: "공개 후 유지보수 및 업데이트",
    websiteSupportLead: "필요에 따라 별도 계약으로 선택하는 월간 지원",
    supportExamplesLabel: "구체적인 지원 사례",
    companyInfoLabel: "운영 회사 소개",
    serviceFor: "이럴 때 선택하세요",
    serviceDeliverables: "주요 지원 내용",
    serviceTerms: "조건 및 지원 범위",
    serviceFaqTitle: "자주 묻는 질문",
    serviceFaqPricing: "비용과 견적은 어떻게 정해지나요?",
    serviceFaqScope: "어디까지 지원받을 수 있나요?",
    serviceFaqProcess: "어떤 절차로 진행되나요?",

    purposeViewServices: "서비스 보기",
    purposeAll: "전체",
    purposeWeb: "웹사이트 정비",
    catalogCategoryWeb: "자사 웹사이트",
    purposeWork: "업무 효율화",
    catalogCategoryWork: "업무 효율화",
    purposeOperate: "안정적인 운영",
    catalogCategoryOther: "기타 지원",
    purposeAdvisory: "종합 IT 지원",
    catalogWebsite: "웹사이트 제작",
    catalogSiteHandover: "웹사이트 인수인계 및 개선",
    catalogWebSystem: "웹 시스템 개발",
    catalogInternalTool: "사내 도구 개발",
    catalogInfrastructure: "사내 IT 인프라 정비",
    catalogOwnApp: "자체 앱 개발",
    purposeWebsiteNeed: "홈페이지를 만들거나 개선하고 싶어요",
    purposeAutomationNeed: "일상 업무를 효율적으로 진행하고 싶어요",
    purposeAdvisorNeed: "IT 상담 파트너가 필요해요",
    purposeFeatures: "특징",
    purposeContact: "상담하기",
    skipToContent: "본문으로 이동",
    officialSite: "Acecore 공식 사이트",
    mainNavigation: "주요 내비게이션",
    mobileNavigation: "모바일 내비게이션",
    footerNavigation: "푸터 내비게이션",
    breadcrumbNavigation: "이동 경로",
    languageSelector: "언어 선택",
    contact: "문의",
    menu: "메뉴",
    operatedBy: "운영: Acecore",
    home: "홈",
    philosophy: "지원 방침",
    services: "서비스",
    works: "사례",
    pricing: "비용 안내",
    guide: "구현 가이드",
    privacy: "개인정보 처리방침",
    insights: "기술 해설",
    insightsEyebrow: "Insights / 기술 해설",
    insightsTitle: "구현과 운영의 판단을 재사용 가능한 지식으로.",
    insightsLead:
      "Astro, Cloudflare, CMS, SEO, 접근성 등을 중심으로 서비스와 사례의 설계 판단을 정리합니다.",
    insightsList: "기술 해설 목록",
    insightsGuideLead: "도입 방향부터 정리하려면 구현 가이드를 확인하세요.",
    viewGuide: "구현 가이드 보기",
    consultationTitle: "조직의 상황에 맞게 정리합니다.",
    consultationBody:
      "글을 그대로 적용하지 않고 현재 사이트, 운영 체계, 제약에 맞춰 필요한 범위를 정리합니다.",
    technicalConsultation: "기술 상담 요청",
    published: "공개",
    updated: "업데이트",
    tags: "태그",
    tableOfContents: "목차",
    authorProfile: "프로필 보기",
    nextStepTitle: "구현 전에 필요한 정리부터 상담할 수 있습니다.",
    nextStepBody:
      "현재 구성, 추가하려는 기능, 운영 제약을 확인한 뒤 필요한 범위와 진행 방식을 정리합니다.",
    layerSummary: "세 가지 설계 계층",
    designDomainsTitle: "화면부터 운영까지 하나의 시스템으로.",
    designDomainsLead:
      "웹은 목적이 아니라 업무를 지원하는 접점입니다. 현장 흐름에 필요한 범위만 조합합니다.",
    viewDetails: "자세히 보기",
    viewAllServices: "전체 서비스 영역 보기",
    viewConsultationEntry: "상담 경로 보기",
    selectedWorkTitle: "작은 과제에서, 운영할 수 있는 형태로.",
    selectedWorkLead:
      "과제를 정리해 어떤 시스템으로 만들었는지 사례별로 소개합니다.",
    viewWorks: "사례 보기",
    servicesEyebrow: "Design domains / 서비스 영역",
    chooseScopeTitle: "먼저 맡길 범위를 선택하세요",
    chooseScopeLead:
      "구상부터 개발을 맡길지, 기존 개발을 공개와 운영까지 진행할지에 따라 상담 경로를 나눕니다.",
    serviceDomainsTitle: "서비스 영역",
    serviceDetailsTitle: "목적별 지원",
    serviceDetailsLead:
      "두 가지 주요 서비스와 세 가지 집중 지원을 구분해 소개합니다.",
    primaryServicesTitle: "두 가지 주요 의뢰 경로",
    primaryServicesLead:
      "구상부터 개발을 맡기거나 기존 개발을 공개와 운영으로 발전시키는 경로 중 선택합니다.",
    focusedSupportTitle: "필요한 범위에 집중한 지원",
    focusedSupportLead:
      "사이트 기능, 품질 개선, 공개 후 운영을 개별 지원에서 선택할 수 있습니다.",
    viewSupportDetails: "상세 지원 보기",
    mainItems: "주요 항목",
    processTitle: "진행 방식",
    processLead:
      "긴밀하게 소통하며 항상 여러분의 이상에 가까워지도록 진행합니다.",
    consultSpecificTitle: "구체적인 진행 방식 상담",
    consultSpecificBody: "업무 흐름, 현재 도구, 어려운 점을 알려주세요.",
    contactLabel: "문의하기",
    challengesLabel: "상담 배경",
    scopeLabel: "지원 범위",
    pricingList: "요금 보기",
    technicalNotes: "기술 자료",
    readTechnicalNote: "기술 자료 읽기 ↗",
    relatedSupport: "관련 지원",
    viewSupport: "지원 내용 보기",
    discussThis: "이 내용 상담하기",
    pricingGuideTitle: "요금 안내",
    pricingCheck: "요금 목록에서 확인",
    securityResponsibility: "보안과 책임 범위",
    guideInsightsTitle: "기술 해설에서 구현 판단을 확인하세요.",
    guideInsightsBody:
      "Astro, Cloudflare, CMS, SEO, 접근성 등 서비스와 사례의 배경 판단을 글별로 정리합니다.",
    pricingEyebrow: "Engagement / 비용 안내",
    priceListTitle: "지원 내용과 요금",
    priceListCaption: "내용과 비용 기준",
    estimateTitle: "정식 금액은 요구사항 정리 후 견적합니다.",
    estimateBody: "목적, 희망 시기, 현재 과제, 예산 범위를 폼에 적어주세요.",
    estimateLabel: "견적 상담하기",
    privacyEyebrow: "Policy / 개인정보 처리",
    privacyHandlingTitle: "개인정보 처리 원칙",
    contactFormLink: "문의 폼으로 이동",
    worksEyebrow: "Selected work / 사례",
    casesTitle: "사례",
    challenge: "과제",
    proposal: "제안",
    result: "성과",
    caseDetails: "사례 상세 보기",
    overview: "개요",
    currentState: "현재",
    challengeAndPolicy: "과제와 방침",
    sustainableShape: "복잡하게 만들지 않고 성장 가능한 형태로.",
    implementationScope: "구현 내용",
    supportInThisCase: "이 사례에 적용한 지원",
    similarPlatformConsultation: "유사한 기반 상담하기",
    viewAcecoreSite: "Acecore 공식 사이트 보기",
    thanksTitle: "문의해 주셔서 감사합니다",
    thanksBody: "내용을 확인한 뒤 보통 1~2영업일 이내에 답변드립니다.",
    returnHome: "홈으로 돌아가기",
    pricingFinder: {
      eyebrow: "요금 찾기 / 간편 진단",
      title: "조건에 맞는 요금 항목 찾기",
      lead: "분류와 규모를 선택하면 요금표에서 관련 항목을 안내합니다. 결과는 참고용이며, 요구사항을 확인한 뒤 개별 견적을 드립니다.",
      categoryLegend: "1. 어떤 작업이 필요하신가요?",
      sizeLegend: "2. 어느 정도 규모로 진행하고 싶으신가요?",
      resultTitle: "조건에 맞는 요금 항목",
      resultCount: "조건에 맞는 요금 항목을 {count}개 찾았습니다.",
      resultSummary: "‘{category}’ × ‘{size}’를 선택했을 때의 기준입니다.",
      resultNote:
        "금액은 참고용입니다. 요구사항을 확인한 뒤 작업 범위와 비용을 개별 견적으로 안내합니다.",
      resultEmpty:
        "조건에 맞는 항목을 찾지 못했습니다. 아래 전체 요금표를 확인해 주세요.",
      jump: "요금표에서 보기",
      reset: "다시 선택",
      listLead: "전체 항목은 아래 요금표에서 확인할 수 있습니다.",
      categories: {
        website: {
          label: "새 웹사이트를 만들고 싶어요",
          hint: "랜딩 페이지·기업 사이트·쇼핑몰·디자인 신규 제작",
        },
        "site-improve": {
          label: "기존 웹사이트를 개선하고 싶어요",
          hint: "기능 추가·SEO·속도·접근성·보안 설정",
        },
        automation: {
          label: "업무를 자동화하거나 시스템화하고 싶어요",
          hint: "자동화·사내 도구·웹 앱·기간 시스템 연동",
        },
        ai: {
          label: "AI를 도입하고 싶어요",
          hint: "업무 개선·사내 챗봇·본격 도입·교육",
        },
        advisor: {
          label: "IT 상담이나 유지보수가 필요해요",
          hint: "IT 자문 엔지니어·웹사이트 유지보수 및 업데이트",
        },
        "it-environment": {
          label: "사내 PC와 네트워크를 정비하고 싶어요",
          hint: "LAN·Microsoft 365 / Google Workspace·기기 설정",
        },
        security: {
          label: "보안을 점검하고 싶어요",
          hint: "공개 전 검토·취약점 진단·개선·지속 지원",
        },
      },
      sizes: {
        small: {
          label: "작게 시작하고 싶어요",
          hint: "구체적인 과제 1개부터 시작",
        },
        standard: {
          label: "필요한 범위를 갖추고 싶어요",
          hint: "필수 기능과 필요한 범위를 고르게 정비",
        },
        large: {
          label: "본격적으로 구축하고 싶어요",
          hint: "맞춤 요구사항·여러 부서·여러 기능까지 확대",
        },
      },
    },
  },
  de: {
    workRelatedServices: "Passende Leistungen",
    websiteBuildTitle: "Erstellung und Neugestaltung",
    websiteBuildLead: "Pakete für eine neue Website oder eine Neugestaltung",
    websiteSupportTitle: "Wartung und Aktualisierung nach dem Start",
    websiteSupportLead:
      "Optionale monatliche Betreuung mit separater Vereinbarung",
    supportExamplesLabel: "Konkrete Unterstützung",
    companyInfoLabel: "Über unser Unternehmen",
    serviceFor: "Wann dieser Service passt",
    serviceDeliverables: "Unsere Unterstützung",
    serviceTerms: "Bedingungen und Umfang",
    serviceFaqTitle: "Häufige Fragen",
    serviceFaqPricing: "Wie werden Preise und Angebote ermittelt?",
    serviceFaqScope: "Welche Unterstützung ist enthalten?",
    serviceFaqProcess: "Wie läuft die Zusammenarbeit ab?",

    purposeViewServices: "Leistungen ansehen",
    purposeAll: "Alle",
    purposeWeb: "Website verbessern",
    catalogCategoryWeb: "Unternehmenswebsite",
    purposeWork: "Arbeit vereinfachen",
    catalogCategoryWork: "Effiziente Abläufe",
    purposeOperate: "IT zuverlässig betreiben",
    catalogCategoryOther: "Weitere Unterstützung",
    purposeAdvisory: "Umfassende IT-Unterstützung",
    catalogWebsite: "Website-Erstellung",
    catalogSiteHandover: "Website-Übernahme und Verbesserung",
    catalogWebSystem: "Websystem-Entwicklung",
    catalogInternalTool: "Entwicklung interner Werkzeuge",
    catalogInfrastructure: "Interne IT-Infrastruktur",
    catalogOwnApp: "Entwicklung eigener Anwendungen",
    purposeWebsiteNeed: "Eine Website erstellen oder verbessern",
    purposeAutomationNeed: "Die tägliche Arbeit effizienter gestalten",
    purposeAdvisorNeed: "Einen IT-Partner finden",
    purposeFeatures: "Leistungen",
    purposeContact: "Kontakt",
    skipToContent: "Zum Inhalt",
    officialSite: "Acecore-Unternehmensseite",
    mainNavigation: "Hauptnavigation",
    mobileNavigation: "Mobile Navigation",
    footerNavigation: "Fußnavigation",
    breadcrumbNavigation: "Brotkrümelnavigation",
    languageSelector: "Sprachauswahl",
    contact: "Kontakt",
    menu: "Menü",
    operatedBy: "Betrieben von Acecore",
    home: "Startseite",
    philosophy: "Vorgehen",
    services: "Leistungen",
    works: "Projekte",
    pricing: "Preise",
    guide: "Implementierungsleitfaden",
    privacy: "Datenschutz",
    insights: "Technische Beiträge",
    insightsEyebrow: "Insights / Technische Beiträge",
    insightsTitle:
      "Entscheidungen aus Umsetzung und Betrieb als wiederverwendbares Wissen.",
    insightsLead:
      "Wir dokumentieren die Entwurfsentscheidungen hinter unseren Leistungen und Projekten zu Astro, Cloudflare, CMS, SEO und Barrierefreiheit.",
    insightsList: "Alle Beiträge",
    insightsGuideLead:
      "Nutzen Sie den Implementierungsleitfaden, um zunächst den Ansatz zu klären.",
    viewGuide: "Implementierungsleitfaden ansehen",
    consultationTitle: "Auf die eigene Situation übertragen.",
    consultationBody:
      "Wir passen den Umfang an Website, Betrieb und Rahmenbedingungen an, statt einen Artikel unverändert anzuwenden.",
    technicalConsultation: "Technische Beratung anfragen",
    published: "Veröffentlicht",
    updated: "Aktualisiert",
    tags: "Tags",
    tableOfContents: "Inhaltsverzeichnis",
    authorProfile: "Profil ansehen",
    nextStepTitle: "Klären Sie die Arbeit vor der Umsetzung.",
    nextStepBody:
      "Wir prüfen den aktuellen Aufbau, gewünschte Funktionen und betriebliche Einschränkungen und definieren daraus Umfang und Vorgehen.",
    layerSummary: "Drei Gestaltungsebenen",
    designDomainsTitle: "Ein System – von der Oberfläche bis zum Betrieb.",
    designDomainsLead:
      "Das Web ist ein Kontaktpunkt zur Unterstützung der Arbeit, nicht das Ziel. Wir kombinieren nur, was der Ablauf benötigt.",
    viewDetails: "Details ansehen",
    viewAllServices: "Alle Leistungsbereiche ansehen",
    viewConsultationEntry: "Beratungsweg wählen",
    selectedWorkTitle: "Von kleinen Herausforderungen zu tragfähigen Lösungen.",
    selectedWorkLead:
      "Jeder Fall zeigt, wie wir das Problem strukturiert und in ein dauerhaft betreibbares System überführt haben.",
    viewWorks: "Projekte ansehen",
    servicesEyebrow: "Design domains / Leistungen",
    chooseScopeTitle: "Wählen Sie zuerst den gewünschten Umfang",
    chooseScopeLead:
      "Beauftragen Sie die Entwicklung ab der Idee oder wählen Sie Beratung, um eine vorhandene Entwicklung bis Veröffentlichung und Betrieb zu bringen.",
    serviceDomainsTitle: "Leistungsbereiche",
    serviceDetailsTitle: "Unterstützung nach Ziel",
    serviceDetailsLead:
      "Zwei Hauptleistungen werden von drei fokussierten Angeboten getrennt.",
    primaryServicesTitle: "Zwei zentrale Wege der Zusammenarbeit",
    primaryServicesLead:
      "Wählen Sie zwischen Entwicklung ab dem Konzept und der Weiterführung einer bestehenden Lösung bis Veröffentlichung und Betrieb.",
    focusedSupportTitle: "Fokussierte Unterstützung für einen klaren Umfang",
    focusedSupportLead:
      "Wählen Sie gezielte Unterstützung für Funktionen, Qualität oder den Betrieb nach dem Start.",
    viewSupportDetails: "Details ansehen",
    mainItems: "Wichtige Punkte",
    processTitle: "Ablauf",
    processLead:
      "Wir stimmen uns eng mit Ihnen ab, damit das Ergebnis Ihrer Vorstellung immer näherkommt.",
    consultSpecificTitle: "Konkretes Vorgehen besprechen",
    consultSpecificBody:
      "Beschreiben Sie Arbeitsablauf, aktuelle Werkzeuge und Probleme.",
    contactLabel: "Kontakt aufnehmen",
    challengesLabel: "Ausgangslage",
    scopeLabel: "Umfang",
    pricingList: "Preise ansehen",
    technicalNotes: "Technische Hinweise",
    readTechnicalNote: "Technischen Hinweis lesen ↗",
    relatedSupport: "Verwandte Leistungen",
    viewSupport: "Leistung ansehen",
    discussThis: "Diese Leistung besprechen",
    pricingGuideTitle: "Preisrahmen",
    pricingCheck: "In der Preisliste prüfen",
    securityResponsibility: "Sicherheit und Verantwortungsgrenzen",
    guideInsightsTitle:
      "Prüfen Sie Umsetzungsentscheidungen in unseren Fachbeiträgen.",
    guideInsightsBody:
      "Die Beiträge erläutern Entscheidungen hinter Leistungen und Projekten zu Astro, Cloudflare, CMS, SEO und Barrierefreiheit.",
    pricingEyebrow: "Engagement / Preise",
    priceListTitle: "Leistungen und Preise",
    priceListCaption: "Richtwerte für Umfang und Kosten",
    estimateTitle:
      "Ein verbindliches Angebot folgt nach Klärung der Anforderungen.",
    estimateBody:
      "Teilen Sie im Formular Ziel, gewünschten Zeitraum, aktuelles Problem und Budgetrahmen mit.",
    estimateLabel: "Angebot besprechen",
    privacyEyebrow: "Policy / Datenschutz",
    privacyHandlingTitle: "Umgang mit personenbezogenen Daten",
    contactFormLink: "Kontaktformular öffnen",
    worksEyebrow: "Selected work / Projekte",
    casesTitle: "Fallstudien",
    challenge: "Herausforderung",
    proposal: "Vorschlag",
    result: "Ergebnis",
    caseDetails: "Falldetails ansehen",
    overview: "Überblick",
    currentState: "Aktueller Stand",
    challengeAndPolicy: "Herausforderung und Vorgehen",
    sustainableShape: "Einfach halten und weiterentwickelbar gestalten.",
    implementationScope: "Umgesetzter Umfang",
    supportInThisCase: "In diesem Fall eingesetzte Leistungen",
    similarPlatformConsultation: "Ähnliche Plattform besprechen",
    viewAcecoreSite: "Acecore-Unternehmensseite ansehen",
    thanksTitle: "Vielen Dank für Ihre Nachricht",
    thanksBody:
      "Wir prüfen sie und antworten in der Regel innerhalb von ein bis zwei Werktagen.",
    returnHome: "Zur Startseite",
    pricingFinder: {
      eyebrow: "Preisfinder / Kurzeinschätzung",
      title: "Finden Sie passende Positionen auf der Preisliste",
      lead: "Wählen Sie eine Kategorie und einen Umfang, um passende Positionen der Preisliste zu sehen. Die Ergebnisse dienen der Orientierung. Nach Prüfung Ihrer Anforderungen erstellen wir ein individuelles Angebot.",
      categoryLegend: "1. Was möchten Sie tun?",
      sizeLegend: "2. Welchen Umfang planen Sie?",
      resultTitle: "Passende Positionen der Preisliste",
      resultCount: "Passende Positionen gefunden: {count}.",
      resultSummary: "Richtwerte für „{category}“ × „{size}“.",
      resultNote:
        "Die Beträge dienen der Orientierung. Nach Prüfung der Anforderungen erhalten Sie ein individuelles Angebot zum Umfang und zu den Kosten.",
      resultEmpty:
        "Keine passende Position gefunden. Die vollständige Preisliste finden Sie weiter unten.",
      jump: "In der Preisliste ansehen",
      reset: "Neu auswählen",
      listLead: "Alle Positionen stehen weiter unten in der Preisliste.",
      categories: {
        website: {
          label: "Eine neue Website erstellen",
          hint: "Landingpages, Unternehmenswebsites, Onlineshops und Design",
        },
        "site-improve": {
          label: "Eine vorhandene Website verbessern",
          hint: "Funktionen, SEO, Ladegeschwindigkeit, Barrierefreiheit und Sicherheitseinstellungen",
        },
        automation: {
          label: "Arbeit automatisieren oder ein Geschäftssystem erstellen",
          hint: "Automatisierung, interne Werkzeuge, Web-Apps und Anbindung an Kernsysteme",
        },
        ai: {
          label: "AI einsetzen",
          hint: "Prozessverbesserung, interne Chatbots, Produktivbetrieb und Schulung",
        },
        advisor: {
          label: "IT-Beratung oder Wartung erhalten",
          hint: "IT Advisor Engineer sowie Wartung und Aktualisierung von Websites",
        },
        "it-environment": {
          label: "Bürocomputer und Netzwerke einrichten",
          hint: "LAN, Microsoft 365 / Google Workspace und Geräteeinrichtung",
        },
        security: {
          label: "Sicherheit prüfen",
          hint: "Prüfung vor Veröffentlichung, Schwachstellenanalyse, Korrekturen und laufende Betreuung",
        },
      },
      sizes: {
        small: {
          label: "Klein anfangen",
          hint: "Auf 1 konkretes Anliegen konzentrieren",
        },
        standard: {
          label: "Das Wesentliche umsetzen",
          hint: "Benötigte Funktionen und den passenden Umfang abdecken",
        },
        large: {
          label: "Eine umfangreichere Lösung umsetzen",
          hint: "Individuelle Anforderungen, mehrere Abteilungen oder mehrere Funktionen einbeziehen",
        },
      },
    },
  },
  ru: {
    workRelatedServices: "Связанные услуги",
    websiteBuildTitle: "Создание и редизайн",
    websiteBuildLead: "Планы для нового сайта или редизайна",
    websiteSupportTitle: "Поддержка и обновления после запуска",
    websiteSupportLead:
      "Необязательная ежемесячная поддержка по отдельному договору",
    supportExamplesLabel: "Примеры поддержки",
    companyInfoLabel: "О нашей компании",
    serviceFor: "Когда выбрать услугу",
    serviceDeliverables: "С чем мы помогаем",
    serviceTerms: "Условия и объём работ",
    serviceFaqTitle: "Частые вопросы",
    serviceFaqPricing: "Как определяются стоимость и смета?",
    serviceFaqScope: "Какая поддержка включена?",
    serviceFaqProcess: "Как проходит работа?",

    purposeViewServices: "Посмотреть услуги",
    purposeAll: "Все",
    purposeWeb: "Улучшить сайт",
    catalogCategoryWeb: "Сайт компании",
    purposeWork: "Упростить работу",
    catalogCategoryWork: "Эффективность работы",
    purposeOperate: "Обеспечить работу ИТ",
    catalogCategoryOther: "Другая поддержка",
    purposeAdvisory: "Комплексная ИТ-поддержка",
    catalogWebsite: "Создание сайтов",
    catalogSiteHandover: "Передача и улучшение сайтов",
    catalogWebSystem: "Разработка веб-систем",
    catalogInternalTool: "Разработка внутренних инструментов",
    catalogInfrastructure: "Внутренняя ИТ-инфраструктура",
    catalogOwnApp: "Разработка собственных приложений",
    purposeWebsiteNeed: "Создать или улучшить сайт",
    purposeAutomationNeed: "Повысить эффективность повседневной работы",
    purposeAdvisorNeed: "Найти ИТ-партнёра",
    purposeFeatures: "Особенности",
    purposeContact: "Связаться",
    skipToContent: "Перейти к содержанию",
    officialSite: "Корпоративный сайт Acecore",
    mainNavigation: "Основная навигация",
    mobileNavigation: "Мобильная навигация",
    footerNavigation: "Навигация в подвале",
    breadcrumbNavigation: "Навигационная цепочка",
    languageSelector: "Выбор языка",
    contact: "Связаться",
    menu: "Меню",
    operatedBy: "Управляется Acecore",
    home: "Главная",
    philosophy: "Подход",
    services: "Услуги",
    works: "Проекты",
    pricing: "Цены",
    guide: "Руководство",
    privacy: "Конфиденциальность",
    insights: "Технические материалы",
    insightsEyebrow: "Insights / Технические материалы",
    insightsTitle:
      "Превращаем решения по внедрению и эксплуатации в повторно используемые знания.",
    insightsLead:
      "Мы описываем проектные решения наших услуг и работ по Astro, Cloudflare, CMS, SEO, доступности и другим темам.",
    insightsList: "Все материалы",
    insightsGuideLead:
      "Чтобы сначала определить подход, откройте руководство по внедрению.",
    viewGuide: "Открыть руководство",
    consultationTitle: "Адаптируйте идеи к своей ситуации.",
    consultationBody:
      "Мы определяем объём с учётом текущего сайта, процессов и ограничений, а не применяем статью без изменений.",
    technicalConsultation: "Запросить техническую консультацию",
    published: "Опубликовано",
    updated: "Обновлено",
    tags: "Теги",
    tableOfContents: "Содержание",
    authorProfile: "Открыть профиль",
    nextStepTitle: "Начните с уточнения задачи до внедрения.",
    nextStepBody:
      "Мы изучим текущую архитектуру, желаемые функции и эксплуатационные ограничения, затем определим объём и подход.",
    layerSummary: "Три уровня проектирования",
    designDomainsTitle: "Единая система — от интерфейса до эксплуатации.",
    designDomainsLead:
      "Веб — это точка взаимодействия, поддерживающая работу, а не самоцель. Мы объединяем только необходимое для процессов.",
    viewDetails: "Подробнее",
    viewAllServices: "Все направления услуг",
    viewConsultationEntry: "Выбрать формат консультации",
    selectedWorkTitle:
      "От небольших задач к решениям, которые можно поддерживать.",
    selectedWorkLead:
      "В каждом кейсе показано, как мы сформулировали задачу и превратили её в устойчивую систему.",
    viewWorks: "Смотреть проекты",
    servicesEyebrow: "Design domains / Услуги",
    chooseScopeTitle: "Сначала выберите объём работ",
    chooseScopeLead:
      "Поручите нам разработку с этапа идеи или выберите консультацию, чтобы довести имеющуюся разработку до публикации и эксплуатации.",
    serviceDomainsTitle: "Направления услуг",
    serviceDetailsTitle: "Поддержка по целям",
    serviceDetailsLead:
      "Две основные услуги отделены от трёх целевых форматов поддержки.",
    primaryServicesTitle: "Два основных формата сотрудничества",
    primaryServicesLead:
      "Выберите разработку от концепции или развитие существующего решения до публикации и эксплуатации.",
    focusedSupportTitle: "Поддержка в определённом объёме",
    focusedSupportLead:
      "Выберите целевую помощь для функций сайта, качества или работы после запуска.",
    viewSupportDetails: "Подробнее о поддержке",
    mainItems: "Основные пункты",
    processTitle: "Процесс",
    processLead:
      "Мы поддерживаем тесное общение, чтобы результат постоянно приближался к вашему замыслу.",
    consultSpecificTitle: "Обсудить практический план",
    consultSpecificBody:
      "Расскажите о процессах, текущих инструментах и проблемах.",
    contactLabel: "Связаться",
    challengesLabel: "Исходная ситуация",
    scopeLabel: "Объём",
    pricingList: "Смотреть цены",
    technicalNotes: "Технические материалы",
    readTechnicalNote: "Читать материал ↗",
    relatedSupport: "Связанные услуги",
    viewSupport: "Смотреть услугу",
    discussThis: "Обсудить эту услугу",
    pricingGuideTitle: "Ориентиры по стоимости",
    pricingCheck: "Проверить в списке цен",
    securityResponsibility: "Безопасность и границы ответственности",
    guideInsightsTitle:
      "Изучите решения по внедрению в технических материалах.",
    guideInsightsBody:
      "Материалы объясняют решения за услугами и проектами по Astro, Cloudflare, CMS, SEO и доступности.",
    pricingEyebrow: "Engagement / Цены",
    priceListTitle: "Услуги и цены",
    priceListCaption: "Ориентиры по объёму и стоимости",
    estimateTitle:
      "Окончательная смета составляется после уточнения требований.",
    estimateBody:
      "Укажите в форме цель, желаемые сроки, текущую проблему и бюджетный диапазон.",
    estimateLabel: "Обсудить смету",
    privacyEyebrow: "Policy / Конфиденциальность",
    privacyHandlingTitle: "Обработка персональных данных",
    contactFormLink: "Открыть форму связи",
    worksEyebrow: "Selected work / Проекты",
    casesTitle: "Кейсы",
    challenge: "Задача",
    proposal: "Предложение",
    result: "Результат",
    caseDetails: "Подробнее о кейсе",
    overview: "Обзор",
    currentState: "Текущее состояние",
    challengeAndPolicy: "Задача и подход",
    sustainableShape: "Простая основа, готовая к развитию.",
    implementationScope: "Выполненные работы",
    supportInThisCase: "Услуги в этом кейсе",
    similarPlatformConsultation: "Обсудить похожую платформу",
    viewAcecoreSite: "Открыть корпоративный сайт Acecore",
    thanksTitle: "Спасибо за сообщение",
    thanksBody:
      "Мы рассмотрим его и обычно отвечаем в течение одного–двух рабочих дней.",
    returnHome: "На главную",
    pricingFinder: {
      eyebrow: "Подбор цен / быстрая оценка",
      title: "Найдите цены, подходящие для вашего проекта",
      lead: "Выберите категорию и масштаб, чтобы увидеть соответствующие позиции в таблице цен. Результаты ориентировочные. Мы подготовим официальную смету после рассмотрения требований.",
      categoryLegend: "1. Что вы хотите сделать?",
      sizeLegend: "2. Какой масштаб проекта вы планируете?",
      resultTitle: "Подходящие позиции в таблице цен",
      resultCount: "Найдено подходящих позиций: {count}.",
      resultSummary: "Ориентиры для «{category}» × «{size}».",
      resultNote:
        "Цены приведены для справки. После изучения требований мы подготовим индивидуальную смету по нужному объёму работ.",
      resultEmpty:
        "Подходящие позиции не найдены. См. полную таблицу цен ниже.",
      jump: "Посмотреть в таблице цен",
      reset: "Выбрать заново",
      listLead: "Все позиции приведены в таблице цен ниже.",
      categories: {
        website: {
          label: "Создать новый сайт",
          hint: "Лендинги, корпоративные сайты, интернет-магазины и дизайн",
        },
        "site-improve": {
          label: "Улучшить существующий сайт",
          hint: "Функции, SEO, скорость, доступность и настройка безопасности",
        },
        automation: {
          label: "Автоматизировать задачи или создать бизнес-систему",
          hint: "Автоматизация, внутренние инструменты, веб-приложения и интеграция с основными системами",
        },
        ai: {
          label: "Внедрить AI",
          hint: "Улучшение процессов, внутренние чат-боты, запуск в эксплуатацию и обучение",
        },
        advisor: {
          label: "Получить ИТ-консультации или обслуживание",
          hint: "ИТ-советник, обслуживание и обновление сайтов",
        },
        "it-environment": {
          label: "Настроить компьютеры и сеть компании",
          hint: "LAN, Microsoft 365 / Google Workspace и настройка устройств",
        },
        security: {
          label: "Проверить безопасность",
          hint: "Проверка перед запуском, оценка уязвимостей, исправления и постоянная поддержка",
        },
      },
      sizes: {
        small: {
          label: "Начать с малого",
          hint: "Сосредоточиться на 1 конкретной задаче",
        },
        standard: {
          label: "Реализовать необходимое",
          hint: "Внедрить необходимые функции в нужном объёме",
        },
        large: {
          label: "Создать более масштабное решение",
          hint: "Учесть индивидуальные требования, несколько отделов или функций",
        },
      },
    },
  },
};

export function getUi(locale: Locale) {
  return ui[locale];
}
