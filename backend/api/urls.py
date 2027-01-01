from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView

from accounts import views as accounts
from clients import views as clients
from company import views as company
from funding import views as funding
from ibs import views as ibs
from pamm import views as pamm
from reports import views as reports
from tasks import views as tasks
from trading import views as trading

router = DefaultRouter()
for prefix, viewset, basename in [
    # accounts
    ("employees", accounts.EmployeeViewSet, "employee"),
    ("employee-comments", accounts.EmployeeCommentViewSet, "employee-comment"),
    ("employee-logs", accounts.EmployeeLogViewSet, "employee-log"),
    ("departments", accounts.DepartmentViewSet, "department"),
    ("features", accounts.FeatureViewSet, "feature"),
    ("login-history", accounts.LoginHistoryViewSet, "login-history"),
    # company
    ("countries", company.CountryViewSet, "country"),
    ("cities", company.CityViewSet, "city"),
    ("regions", company.RegionViewSet, "region"),
    ("languages", company.LanguageViewSet, "language"),
    ("currencies", company.CurrencyViewSet, "currency"),
    ("company-images", company.CompanyImageViewSet, "company-image"),
    ("document-types", company.DocumentTypeViewSet, "document-type"),
    ("kyc-rules", company.KYCRuleViewSet, "kyc-rule"),
    ("email-types", company.EmailTypeViewSet, "email-type"),
    ("email-defaults", company.EmailDefaultViewSet, "email-default"),
    ("blacklisted-ips", company.BlacklistedIPViewSet, "blacklisted-ip"),
    ("whitelabels", company.WhitelabelViewSet, "whitelabel"),
    ("chat-settings", company.ChatSettingViewSet, "chat-setting"),
    # clients
    ("clients", clients.ClientViewSet, "client"),
    ("tags", clients.TagViewSet, "tag"),
    ("tag-logs", clients.TagLogViewSet, "tag-log"),
    ("comments", clients.CommentViewSet, "comment"),
    ("reminders", clients.ReminderViewSet, "reminder"),
    ("communications", clients.CommunicationViewSet, "communication"),
    ("documents", clients.DocumentViewSet, "document"),
    ("applications", clients.ApplicationViewSet, "application"),
    ("activity-logs", clients.ActivityLogViewSet, "activity-log"),
    ("search-profiles", clients.SearchProfileViewSet, "search-profile"),
    ("lead-lists", clients.LeadListViewSet, "lead-list"),
    # tasks
    ("tasks", tasks.TaskViewSet, "task"),
    # trading
    ("platforms", trading.PlatformViewSet, "platform"),
    ("account-types", trading.AccountTypeViewSet, "account-type"),
    ("account-type-rules", trading.AccountTypeRuleViewSet, "account-type-rule"),
    ("account-groups", trading.AccountGroupViewSet, "account-group"),
    ("symbols", trading.SymbolViewSet, "symbol"),
    ("symbol-markups", trading.SymbolMarkupViewSet, "symbol-markup"),
    ("trading-accounts", trading.TradingAccountViewSet, "trading-account"),
    ("trades", trading.TradeViewSet, "trade"),
    ("group-requests", trading.GroupRequestViewSet, "group-request"),
    ("exposure-covers", trading.ExposureCoverViewSet, "exposure-cover"),
    ("platform-logs", trading.PlatformLogViewSet, "platform-log"),
    # funding
    ("transactions", funding.TransactionViewSet, "transaction"),
    ("client-payment-methods", funding.ClientPaymentMethodViewSet, "client-payment-method"),
    ("invoices", funding.InvoiceViewSet, "invoice"),
    ("invoice-payments", funding.InvoicePaymentViewSet, "invoice-payment"),
    ("company-wallet-entries", funding.CompanyWalletEntryViewSet, "company-wallet-entry"),
    # ibs
    ("ibs", ibs.IBViewSet, "ib"),
    ("campaigns", ibs.CampaignViewSet, "campaign"),
    ("rebate-rules", ibs.RebateRuleViewSet, "rebate-rule"),
    ("rebates", ibs.RebateViewSet, "rebate"),
    ("rebate-issues", ibs.RebateIssueViewSet, "rebate-issue"),
    ("ib-links", ibs.IBLinkViewSet, "ib-link"),
    ("sales-links", ibs.SalesLinkViewSet, "sales-link"),
    # pamm
    ("pamm-traders", pamm.PammTraderViewSet, "pamm-trader"),
    ("pamm-links", pamm.PammLinkViewSet, "pamm-link"),
    ("pamm-periods", pamm.PammPeriodViewSet, "pamm-period"),
    # reports
    ("reports", reports.CustomReportViewSet, "report"),
    ("notifications", reports.NotificationViewSet, "notification"),
]:
    router.register(prefix, viewset, basename=basename)

urlpatterns = [
    path("auth/login/", accounts.LoginView.as_view()),
    path("auth/refresh/", TokenRefreshView.as_view()),
    path("auth/logout/", accounts.LogoutView.as_view()),
    path("auth/me/", accounts.MeView.as_view()),
    path("auth/2fa/", accounts.TwoFactorView.as_view()),
    path("lookups/", company.LookupsView.as_view()),
    path("settings/", company.SettingsView.as_view()),
    path("settings/test-smtp/", company.TestSmtpView.as_view()),
    path("settings/reset-colors/", company.ResetColorsView.as_view()),
    path("sales-dashboard/", reports.SalesDashboardView.as_view()),
    path("sales-dashboard/<str:part>/", reports.SalesDashboardView.as_view()),
    path("risk/<str:report>/", trading.RiskReportView.as_view()),
    path("revenue/", trading.RevenueView.as_view()),
    path("pamm-dashboard/", pamm.PammDashboardView.as_view()),
    path("table-configs/<str:table>/", reports.TableConfigView.as_view()),
    path("", include(router.urls)),
]
