"use client";
import { TeamRosterProvider } from "@/components/team-roster";
import { AppSelect } from "@/components/ui/app-controls";
import { PersonAvatar, TeamProfilesProvider } from "@/components/team-profile";
import { ActionFeedback } from "@/components/dashboard/action-feedback";
import { AdvanceReview } from "@/components/dashboard/advance-review";
import { CreativeActionList } from "@/components/dashboard/daily-actions";
import { OwnerHomeLayout } from "@/components/dashboard/owner-home-layout";
import { OwnerWeeklyHours } from "@/components/dashboard/owner-weekly-hours";
import { HeldPaymentAlerts } from "@/components/dashboard/held-payment-alerts";
import { RecordPaymentDialog } from "@/components/dashboard/record-payment";
import { FeatureBoundary } from "@/components/ui/feature-boundary";

import { AlertsPage, UnreadBadge } from "@/components/alerts";
import { CreativeWorkPage, CreativeWorkPreview } from "@/components/creative-work";
import { PullToRefresh, useRefreshSource } from "@/components/dashboard-refresh";
import { DashboardVersionFooter } from "@/components/dashboard-version-footer";
import { AddPay } from "@/components/dashboard/add-pay";
import { OwnerFinancialSummary, PeriodTotals } from "@/components/dashboard/financial-summary";
import {
  CloseMobileMenu,
  DashboardNavigation,
  EMPLOYEE_NAV_ITEMS,
  MobileMenuButton,
  NAV_ITEMS,
  SettingsNavigation,
} from "@/components/dashboard/navigation";
import { OwnerAttention } from "@/components/dashboard/owner-overview";
import { PaymentOverrideForm, StripeMatchForm } from "@/components/dashboard/payment-forms";
import { RentalTable } from "@/components/dashboard/rental-table";
import { EmptyState, Logo } from "@/components/dashboard/shared";
import { GithubWorkflowDialog, type OwnerWorkflowRequest } from "@/components/github-workflow-dialog";
import { MobileToolbar } from "@/components/mobile-toolbar";
import { TeamAccountSetup, type NewTeamSettings } from "@/components/team-account-setup";
import {
  EmployeeEngagementBar,
  EmployeeEngagementProvider,
  SmoothStarSidebar,
  TeamEngagementReview,
} from "@/components/team-engagement";
import { ContractorRun } from "@/components/dashboard/contractor-run";
import { teamEarnings } from "@/lib/team-summary.mjs";
import { TeamNotifications } from "@/components/team-notifications";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
} from "@/components/ui/sidebar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { AppointmentAudit } from "./appointment-audit";
import { annualEarnings, dashboardEarnings, dashboardRentals, earningsYears } from "@/lib/dashboard-earnings";
import { useDashboardNavigation } from "@/lib/use-dashboard-navigation";
import type { PaymentFilter } from "@/lib/dashboard-presentation";
import { customerPaymentState, dollars, formatDate, formatTime } from "@/lib/dashboard-presentation";
import type { DashboardPayload, StudioGuideline } from "@/lib/dashboard-types";

import { MAX_GUIDELINE_UPDATE_BYTES, createGuidePatch } from "@/lib/studio-guidelines.mjs";
import { TEAM, studioLocal } from "@/lib/team-schedule.mjs";

import { useAlerts } from "@/lib/use-alerts";
import { useCreativeWork } from "@/lib/use-creative-work";
import { usePayroll } from "@/lib/use-payroll";
import { BarChart3, Bell, ChevronDown, LogOut } from "lucide-react";
import { useMemo, useState } from "react";
import { useClock } from "@/lib/use-clock";

import { DeferredSection } from "@/components/ui/deferred-section";
import { PageLoading } from "@/components/ui/page-state";
import { encryptWorkflowPayload } from "@/lib/dashboard-crypto";
import dynamic from "next/dynamic";
const DashboardSettings = dynamic(
  () => import("@/components/dashboard-settings").then((module) => module.DashboardSettings),
  { loading: PageLoading },
);
const EventPlanner = dynamic(() => import("@/components/event-planner").then((module) => module.EventPlanner), {
  loading: PageLoading,
});
const StudioGuidePage = dynamic(() => import("@/components/studio-guide").then((module) => module.StudioGuidePage), {
  loading: PageLoading,
});
const StudioInfoPage = dynamic(() => import("@/components/studio-info").then((module) => module.StudioInfoPage), {
  loading: PageLoading,
});
const PayoutPage = dynamic(() => import("@/components/dashboard/payout-page").then((module) => module.PayoutPage), {
  loading: PageLoading,
});
const TeamPage = dynamic(() => import("@/components/dashboard/team-page").then((module) => module.TeamPage), {
  loading: PageLoading,
});
const TeamSchedulingPage = dynamic(
  () => import("@/components/team-scheduling").then((module) => module.TeamSchedulingPage),
  { loading: PageLoading },
);
const FinancialReports = dynamic(() => import("@/components/dashboard/financial-reports"), { loading: PageLoading });
export default function DashboardView({
  payload,
  dark,
  setDark,
  onLogout,
  onRefresh,
  sessionPassword,
  schedulingToken,
}: {
  payload: DashboardPayload;
  dark: boolean;
  setDark: (value: boolean) => void;
  onLogout: () => void;
  onRefresh: () => Promise<boolean>;
  sessionPassword: string;
  schedulingToken: string;
}) {
  useRefreshSource(onRefresh);
  const isOwner = payload.role === "owner";
  const employeeId = isOwner ? undefined : payload.user.id;
  const creative = useCreativeWork(schedulingToken);
  const {
    view,
    setView,
    teamSetupOpen,
    setTeamSetupOpen,
    navigate,
    navigateToolbar,
    toolbarRefresh,
    quietRefresh,
    openAlert,
    openAppointment,
    openCreative,
    openSource,
    openChecklist,
    focusedAlert,
    closeFocus,
    alertWorkLoading,
  } = useDashboardNavigation(isOwner, creative.refresh);
  const alerts = useAlerts(schedulingToken, view === "alerts");
  const payroll = usePayroll(schedulingToken, payload.payroll);
  const plannerPreferenceKey = `smooth:event-planner:${payload.user.id}`;
  const [plannerEnabled, setPlannerEnabled] = useState(() => {
    try {
      return localStorage.getItem(plannerPreferenceKey) === "true";
    } catch {
      return false;
    }
  });
  const changePlannerEnabled = (enabled: boolean) => {
    setPlannerEnabled(enabled);
    try {
      localStorage.setItem(plannerPreferenceKey, String(enabled));
    } catch {
      /* Session preference still works. */
    }
    if (!enabled && view === "planner") setView("settings");
  };
  const now = useClock();
  const hour = new Date(now).getHours();
  const currentYear = Number(studioLocal(now).slice(0, 4));
  const [earningsYear, setEarningsYear] = useState(currentYear);
  const [teamSetupBusy, setTeamSetupBusy] = useState(false);
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("all");
  const [paidThrough, setPaidThrough] = useState(() => studioLocal(Date.now()).slice(0, 10));
  const [payoutEmployee, setPayoutEmployee] = useState("rayne");
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentOverrideOpen, setPaymentOverrideOpen] = useState(false);
  const [paymentReviewRentalId, setPaymentReviewRentalId] = useState("");
  const [stripeMatchOpen, setStripeMatchOpen] = useState(false);
  const [stripeMatchPaymentId, setStripeMatchPaymentId] = useState("");
  const [workflowOpen, setWorkflowOpen] = useState(false);
  const [workflowRequest, setWorkflowRequest] = useState<OwnerWorkflowRequest | null>(null);
  const rentals = useMemo(() => dashboardRentals(payload.rentals, payroll.state), [payload.rentals, payroll.state]);
  const advance = payroll.state?.balances.find((item) => item.employeeId === employeeId);
  const account = payroll.state?.accounts?.find((item) => item.employeeId === employeeId);
  const visibleRentals = useMemo(
    () => (employeeId ? rentals.filter((rental) => rental.assignedEmployeeIds.includes(employeeId)) : rentals),
    [employeeId, rentals],
  );
  const pastRentals = useMemo(
    () => visibleRentals.filter((rental) => Date.parse(rental.end) <= now),
    [visibleRentals, now],
  );
  const reviewRentals = useMemo(() => rentals.filter((rental) => customerPaymentState(rental) === "review"), [rentals]);
  const stripeConnected = Boolean(payload.integrations?.stripe && payload.stripeSummary);
  const { metrics, monthly, upcomingCount } = useMemo(
    () => dashboardEarnings(visibleRentals, creative.items, employeeId, payroll.state?.accounts),
    [visibleRentals, creative.items, employeeId, payroll.state?.accounts],
  );
  const showEmployeeEarnings = !isOwner && view === "payouts";
  const years = useMemo(
    () => (showEmployeeEarnings ? earningsYears(visibleRentals, creative.items, currentYear) : []),
    [showEmployeeEarnings, visibleRentals, creative.items, currentYear],
  );
  const payoutSummary = useMemo(
    () =>
      showEmployeeEarnings
        ? annualEarnings(visibleRentals, creative.items, payload.user.id, earningsYear, account)
        : { metrics, monthly, rentals: visibleRentals },
    [showEmployeeEarnings, visibleRentals, creative.items, payload.user.id, earningsYear, account, metrics, monthly],
  );

  const displayName = isOwner ? "Smooth" : payload.user.name;

  const prepareTeamSetup = async (settings: NewTeamSettings) => {
    setTeamSetupBusy(true);
    try {
      const envelope = await encryptWorkflowPayload(settings, sessionPassword);
      setTeamSetupOpen(false);
      openWorkflow({
        workflowId: "update-team.yml",
        title: "Activate employee accounts",
        actionLabel: "Activate accounts",
        description: "Create private logins, enable scheduling access, and refresh the team dashboards.",
        inputs: { team_envelope: JSON.stringify(envelope) },
        details: Object.entries(settings.employees).map(([id, entry]) => ({
          label: TEAM.find((p) => p.id === id)?.name ?? id,
          value: `${entry.email} · ${entry.compensation.type === "hourly" ? dollars(entry.compensation.hourlyCents!, true) + "/hour" : entry.compensation.type === "commission" ? entry.compensation.rate! * 100 + "%" : "Pay rate to be set"}`,
        })),
      });
    } finally {
      setTeamSetupBusy(false);
    }
  };

  const openWorkflow = (request: OwnerWorkflowRequest) => {
    setWorkflowRequest(request);
    window.setTimeout(() => setWorkflowOpen(true), 0);
  };

  const openPayoutWorkflow = () => setPaymentDialogOpen(true);

  const openCalendarSync = () =>
    openWorkflow({
      workflowId: "calendar-sync.yml",
      title: "Sync Calendar and Stripe",
      description: "This refreshes appointments, payments, payroll, and team assignment notes.",
      actionLabel: "Start data sync",
      details: [
        { label: "Calendar", value: payload.calendarName },
        { label: "Payments", value: stripeConnected ? "Stripe connected" : "Calendar fields only" },
        { label: "Import range", value: "January 1, 2026 through today" },
        {
          label: "Current data generated",
          value: `${formatDate(payload.generatedAt, true)} at ${formatTime(payload.generatedAt)}`,
        },
      ],
    });

  const publishStudioGuide = async (entries: StudioGuideline[]) => {
    if (!isOwner || !sessionPassword)
      throw new Error("Unlock the Smooth dashboard again before publishing Studio Guidelines.");
    const submittedGuide = createGuidePatch(payload.rulebook, entries);
    if (!submittedGuide.upserts.length && !submittedGuide.deleteIds.length)
      throw new Error("There are no new changes to publish.");
    if (new TextEncoder().encode(JSON.stringify(submittedGuide)).length > MAX_GUIDELINE_UPDATE_BYTES) {
      throw new Error(
        "These changes exceed the 40 KB update limit. Shorten the new instructions or publish a smaller group of changes.",
      );
    }
    const encryptedGuide = await encryptWorkflowPayload(submittedGuide, sessionPassword);
    openWorkflow({
      workflowId: "update-guidelines.yml",
      title: "Publish Studio Guidelines",
      description: "This shares your saved guidelines with every team member and republishes the portal.",
      actionLabel: "Publish guidelines",
      inputs: { guide_envelope: JSON.stringify(encryptedGuide) },
      details: [
        { label: "Guidelines", value: String(entries.length) },
        { label: "Categories", value: String(new Set(entries.map((entry) => entry.category)).size) },
        { label: "Visibility", value: "Every logged-in team dashboard" },
      ],
    });
  };

  function reviewRentalPayment(id: string) {
    setPaymentReviewRentalId(id);
    setPaymentOverrideOpen(true);
  }
  const openPaymentOverride = () => {
    if (reviewRentals.length) setPaymentOverrideOpen(true);
  };
  const openStripeMatch = (paymentId = "") => {
    setStripeMatchPaymentId(paymentId);
    setStripeMatchOpen(true);
  };
  const reviewPayments = () => {
    setPaymentFilter("review");
    setView("rentals");
  };

  return (
    <TeamRosterProvider key={payload.user.id} token={schedulingToken}>
      <TeamProfilesProvider key={payload.user.id} token={schedulingToken} userId={payload.user.id}>
        <SidebarProvider>
          <ActionFeedback />
          <EmployeeEngagementProvider
            key={payload.user.id}
            token={schedulingToken}
            enabled={!isOwner}
            homeActive={view === "overview"}
          >
            {isOwner && (
              <TeamAccountSetup
                open={teamSetupOpen}
                onOpenChange={setTeamSetupOpen}
                employees={payload.employees}
                busy={teamSetupBusy}
                onSubmit={prepareTeamSetup}
                enabled={Boolean(payload.workflowAccess)}
              />
            )}
            <Sidebar className="dashboard-sidebar" collapsible="offcanvas">
              <SidebarHeader className="sidebar-brand">
                <CloseMobileMenu />
                <Logo compact />
              </SidebarHeader>
              <SidebarContent className="studio-sidebar-content">
                <DashboardNavigation
                  plannerEnabled={plannerEnabled}
                  isOwner={isOwner}
                  accountId={payload.user.id}
                  view={view}
                  onNavigate={navigate}
                  unread={alerts.unreadCount}
                />
                {!isOwner && (
                  <div className="sidebar-progress">
                    <SmoothStarSidebar />
                  </div>
                )}
              </SidebarContent>
              <SidebarFooter className="studio-sidebar-footer">
                <SettingsNavigation active={view === "settings"} onOpen={() => navigate("settings")} />
                <div className="sidebar-user">
                  <PersonAvatar personId={payload.user.id} name={displayName} className="user-avatar" />
                  <div>
                    <strong>{displayName}</strong>
                    <span>{isOwner ? "Studio dashboard" : "Team member"}</span>
                  </div>
                  <button aria-label="Log out" title="Log out" onClick={onLogout}>
                    <LogOut size={18} />
                  </button>
                </div>
              </SidebarFooter>
            </Sidebar>

            <SidebarInset className={`dashboard-main${isOwner ? " owner-dashboard" : ""}`}>
              <header className="dashboard-topbar">
                <div className="topbar-heading">
                  <MobileMenuButton />
                  <div className="topbar-title">
                    <div>
                      <h1 className={view === "overview" ? "dashboard-greeting" : undefined}>
                        {view === "overview"
                          ? `Good ${hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"}, ${displayName}`
                          : (isOwner ? NAV_ITEMS : EMPLOYEE_NAV_ITEMS).find((item) => item.key === view)?.label}
                      </h1>
                    </div>
                  </div>
                </div>
                <div className="topbar-actions">
                  {isOwner && view === "overview" && <div id="home-layout-actions" />}
                  {payload.source === "sample" && (
                    <Badge className="sample-badge" variant="outline">
                      Preview data
                    </Badge>
                  )}
                  <Button
                    className="topbar-alerts"
                    variant="outline"
                    size="icon"
                    title="Alerts"
                    aria-label={`Alerts${alerts.unreadCount ? `, ${alerts.unreadCount} unread` : ""}`}
                    onClick={() => navigate("alerts")}
                  >
                    <Bell size={20} />
                    <UnreadBadge count={alerts.unreadCount} />
                  </Button>
                </div>
              </header>
              <PullToRefresh page={view} request={toolbarRefresh} quietRequestId={quietRefresh} />
              <div className="dashboard-refresh-body">
                <FeatureBoundary key={view}>
                  <div
                    className={`dashboard-content${!isOwner && view === "payouts" ? " employee-earnings-view" : ""}`}
                  >
                    {isOwner && view === "overview" && (
                      <ContractorRun home token={schedulingToken} open={() => navigate("payouts")} />
                    )}
                    {isOwner && view === "payouts" && (
                      <HeldPaymentAlerts
                        token={schedulingToken}
                        employees={payload.employees}
                        receipts={payroll.state?.paymentReceipts}
                        refresh={payroll.refresh}
                      />
                    )}
                    {isOwner && view === "payouts" && (
                      <ContractorRun
                        token={schedulingToken}
                        payroll={payroll.state}
                        employees={payload.employees}
                        stale={!!payroll.error || !!creative.error}
                        holds={teamEarnings(payload.employees, rentals, creative.items)
                          .filter((p) => p.missingRates > 0)
                          .map((p) => p.id)}
                        review={(id, day) => {
                          setPaidThrough(day);
                          setPayoutEmployee(id);
                          openPayoutWorkflow();
                        }}
                      />
                    )}
                    {view === "alerts" && (
                      <AlertsPage
                        isOwner={isOwner}
                        state={alerts}
                        onOpen={(alert) => void openAlert(alert)}
                        deliveryToken={isOwner ? schedulingToken : undefined}
                        action={
                          isOwner ? (
                            <TeamNotifications token={schedulingToken} employees={payload.employees} />
                          ) : undefined
                        }
                      />
                    )}
                    {["overview", "team", "payouts"].includes(view) && creative.error && (
                      <p className="creative-notice" role="alert">
                        Other work and pay totals could not be refreshed.{" "}
                        <button onClick={() => void creative.refresh()}>Try again</button>
                      </p>
                    )}
                    {view === "payouts" && payroll.error && (
                      <p className="schedule-warning" role="status">
                        {payroll.error}
                      </p>
                    )}
                    {view === "payouts" && isOwner && (
                      <AdvanceReview
                        token={schedulingToken}
                        payroll={payroll.state}
                        employees={payload.employees}
                        rentals={rentals}
                        onSync={openCalendarSync}
                        onFixPayment={reviewRentalPayment}
                        onReviewed={payroll.updateReviewSummary}
                        onOpenSource={openSource}
                      />
                    )}
                    {view === "settings" && (
                      <DashboardSettings
                        plannerEnabled={plannerEnabled}
                        onPlannerChange={changePlannerEnabled}
                        employees={isOwner ? payload.employees : undefined}
                        teamAccess={isOwner ? payload.teamAccess : undefined}
                        token={schedulingToken}
                        profile={{ id: payload.user.id, label: displayName, role: payload.role }}
                        password={sessionPassword}
                        dark={dark}
                        onThemeChange={setDark}
                        onSync={isOwner ? openCalendarSync : undefined}
                        lastSynced={`${formatDate(payload.generatedAt, true)} · ${formatTime(payload.generatedAt)}`}
                      />
                    )}
                    {view === "checklists" && (
                      <StudioInfoPage
                        token={schedulingToken}
                        isOwner={isOwner}
                        userId={payload.user.id}
                        section="checklists"
                      />
                    )}
                    {view === "creative" && (
                      <CreativeWorkPage
                        state={creative}
                        employees={payload.employees}
                        isOwner={isOwner}
                        focusLoading={alertWorkLoading}
                        focusId={focusedAlert?.target === "creative" ? focusedAlert.id : undefined}
                        onCloseFocus={closeFocus}
                      />
                    )}
                    {view === "overview" && !isOwner && (
                      <TeamSchedulingPage
                        onChecklist={openChecklist}
                        token={schedulingToken}
                        userId={payload.user.id}
                        isOwner={false}
                        home={{
                          work: <CreativeActionList state={creative} isOwner={false} onOpen={openCreative} />,
                          extras: <EmployeeEngagementBar />,
                          rentals: visibleRentals,
                          owed: metrics.owed,
                          advance,
                          onAvailability: () => setView("availability"),
                          onSchedule: () => setView("scheduling"),
                          onEarnings: () => setView("payouts"),
                          onGuide: () => setView("guide"),
                          onChecklist: openChecklist,
                        }}
                      />
                    )}
                    {view === "overview" && isOwner && (
                      <OwnerHomeLayout
                        token={schedulingToken}
                        sections={{
                          upcoming: (
                            <TeamSchedulingPage
                              token={schedulingToken}
                              userId={payload.user.id}
                              isOwner
                              ownerHome={{ onSchedule: () => setView("scheduling") }}
                              onPayment={reviewRentalPayment}
                            />
                          ),
                          attention: (
                            <CreativeActionList state={creative} isOwner onOpen={openCreative}>
                              <OwnerAttention
                                reviewCount={reviewRentals.length}
                                unmatchedCount={
                                  payload.stripeSummary?.unmatchedPaymentCount ??
                                  payload.unmatchedStripePayments?.length ??
                                  0
                                }
                                stripeConnected={stripeConnected}
                                onReview={reviewPayments}
                                onMatch={() => openStripeMatch()}
                                onPayouts={() => setView("payouts")}
                              />
                            </CreativeActionList>
                          ),
                          finances: (
                            <DeferredSection
                              className="home-finances"
                              summary={
                                <>
                                  Financial summary
                                  <ChevronDown size={18} />
                                </>
                              }
                            >
                              <OwnerFinancialSummary
                                rentals={visibleRentals}
                                creative={creative}
                                upcomingCount={upcomingCount}
                                totalOwed={metrics.owed}
                                onSchedule={() => setView("scheduling")}
                                onPayouts={() => setView("payouts")}
                              />
                            </DeferredSection>
                          ),
                          hours: (
                            <OwnerWeeklyHours employees={payload.employees} rentals={rentals} token={schedulingToken} />
                          ),
                          creative: <CreativeWorkPreview state={creative} isOwner onOpen={() => setView("creative")} />,
                          reports: (
                            <DeferredSection
                              className="owner-reports"
                              summary={
                                <>
                                  <span className="owner-reports-icon">
                                    <BarChart3 size={21} />
                                  </span>
                                  <span className="owner-reports-copy">
                                    <strong>Financial reports</strong>
                                    <small>Revenue, Stripe, and category breakdowns</small>
                                  </span>
                                  <span className="owner-reports-toggle">
                                    <span className="reports-show">Show reports</span>
                                    <span className="reports-hide">Hide reports</span>
                                    <ChevronDown size={18} />
                                  </span>
                                </>
                              }
                            >
                              <FinancialReports
                                rentals={visibleRentals}
                                creative={creative.items}
                                monthly={monthly}
                                summary={payload.stripeSummary}
                                payments={payload.unmatchedStripePayments ?? []}
                                onMatch={openStripeMatch}
                              />
                            </DeferredSection>
                          ),
                        }}
                      />
                    )}

                    {view === "rentals" && isOwner && (
                      <AppointmentAudit
                        rentals={visibleRentals}
                        unpriced={payload.unpricedAppointments}
                        employees={payload.employees}
                        payroll={payroll.state}
                        error={payroll.error}
                        payment={paymentFilter}
                        setPayment={setPaymentFilter}
                        onOpen={openAppointment}
                        onPayment={reviewRentals.length ? openPaymentOverride : undefined}
                        onReview={reviewRentalPayment}
                      />
                    )}
                    {view === "team" && isOwner && (
                      <Tabs defaultValue="people" className="owner-team-tabs">
                        <TabsList aria-label="Team sections">
                          <TabsTrigger value="people">People</TabsTrigger>
                          <TabsTrigger value="engagement">Check-ins &amp; rewards</TabsTrigger>
                        </TabsList>
                        <TabsContent value="people">
                          <TeamPage
                            token={schedulingToken}
                            payroll={payroll.state}
                            employees={payload.employees}
                            rentals={rentals}
                            creative={creative.items}
                            onSetup={() => setTeamSetupOpen(true)}
                          />
                        </TabsContent>
                        <TabsContent value="engagement">
                          <TeamEngagementReview token={schedulingToken} />
                        </TabsContent>
                      </Tabs>
                    )}
                    {view === "payouts" && (
                      <>
                        {!isOwner && (
                          <div className="employee-earnings-heading">
                            <label>
                              Year
                              <AppSelect value={earningsYear} onValueChange={(value) => setEarningsYear(Number(value))}>
                                {years.map((year) => (
                                  <option key={year} value={year}>
                                    {year}
                                  </option>
                                ))}
                              </AppSelect>
                            </label>
                          </div>
                        )}
                        <RecordPaymentDialog
                          key={String(paymentDialogOpen) + payoutEmployee + paidThrough}
                          initialThrough={paidThrough}
                          open={paymentDialogOpen}
                          onOpenChange={setPaymentDialogOpen}
                          employeeId={payoutEmployee}
                          employees={payload.employees}
                          token={schedulingToken}
                          onSaved={async () => {
                            await Promise.all([payroll.refresh(), creative.refresh()]);
                          }}
                        />
                        <PayoutPage
                          token={schedulingToken}
                          paycheckNotice={
                            isOwner ? (
                              <TeamNotifications token={schedulingToken} employees={payload.employees} paycheck />
                            ) : undefined
                          }
                          addPay={
                            isOwner ? (
                              <AddPay token={schedulingToken} employees={payload.employees} state={creative} />
                            ) : undefined
                          }
                          creative={creative.items}
                          payroll={payroll.state}
                          employeeId={employeeId}
                          employees={payload.employees}
                          metrics={payoutSummary.metrics}
                          monthly={payoutSummary.monthly}
                          onContinue={() => {
                            setPaidThrough(
                              payroll.state?.suggestedPaymentThrough ?? studioLocal(Date.now()).slice(0, 10),
                            );
                            openPayoutWorkflow();
                          }}
                          paidThrough={paidThrough}
                          payoutEmployee={payoutEmployee}
                          rentals={payoutSummary.rentals}
                          setPaidThrough={setPaidThrough}
                          setPayoutEmployee={setPayoutEmployee}
                        />
                        <CreativeWorkPage
                          state={creative}
                          employees={payload.employees}
                          isOwner={isOwner}
                          earningsOnly
                          focusLoading={alertWorkLoading}
                          focusId={focusedAlert?.target === "payouts" ? focusedAlert.id : undefined}
                          onCloseFocus={closeFocus}
                          year={isOwner ? undefined : earningsYear}
                        />
                        {!isOwner && earningsYear === currentYear && (
                          <PeriodTotals creative={creative.items} employeeId={employeeId} rentals={visibleRentals} />
                        )}
                        {!isOwner && payoutSummary.rentals.length > 0 && (
                          <article className="panel employee-earnings-details">
                            <div className="panel-heading">
                              <div>
                                <h2>Earnings by appointment</h2>
                                <p>Upcoming amounts are estimates. Studio shifts are listed in Schedule.</p>
                              </div>
                            </div>
                            <RentalTable employeeId={employeeId} rentals={payoutSummary.rentals} />
                          </article>
                        )}
                      </>
                    )}
                    {view === "guide" && (
                      <StudioGuidePage
                        isOwner={isOwner}
                        draftPassword={sessionPassword}
                        teamToken={schedulingToken}
                        onPublish={publishStudioGuide}
                        rulebook={payload.rulebook}
                      />
                    )}
                    {view === "planner" && isOwner && (
                      <EventPlanner
                        token={schedulingToken}
                        onSchedule={() => setView("scheduling")}
                        onAvailability={() => setView("availability")}
                      />
                    )}
                    {(view === "scheduling" || view === "availability") && (
                      <TeamSchedulingPage
                        onPayment={isOwner ? reviewRentalPayment : undefined}
                        onChecklist={openChecklist}
                        focusId={focusedAlert?.target === "scheduling" ? focusedAlert.id : undefined}
                        onCloseFocus={closeFocus}
                        availabilityOnly={view === "availability"}
                        onAvailability={() => setView("availability")}
                        isOwner={isOwner}
                        token={schedulingToken}
                        userId={payload.user.id}
                        calendarSync={payload.calendarAssignmentSync}
                        pastContent={
                          !isOwner ? (
                            <article className="panel">
                              <div className="panel-heading">
                                <div>
                                  <h2>Past appointments</h2>
                                  <p>Completed appointments and their payment status.</p>
                                </div>
                              </div>
                              {pastRentals.length ? (
                                <RentalTable onOpen={openAppointment} employeeId={employeeId} rentals={pastRentals} />
                              ) : (
                                <EmptyState
                                  title="No past appointments yet"
                                  copy="Your completed appointments will appear here after syncing."
                                />
                              )}
                            </article>
                          ) : undefined
                        }
                        onSetup={
                          isOwner
                            ? () =>
                                openWorkflow({
                                  workflowId: "deploy-team-api.yml",
                                  title: "Activate team scheduling",
                                  description:
                                    "Deploy the scheduling backend to your existing Cloudflare Worker, prepare its database, and sync Calendar appointments and rental team notes.",
                                  actionLabel: "Deploy and activate",
                                  details: [
                                    { label: "Worker", value: "smooth-studios-team-api" },
                                    { label: "Database", value: "smooth-studios-team-db" },
                                    { label: "Credentials", value: "Existing GitHub Actions secrets" },
                                  ],
                                })
                            : undefined
                        }
                      />
                    )}
                  </div>
                </FeatureBoundary>
                <DashboardVersionFooter viewer={isOwner ? "owner" : "employee"} />
              </div>
            </SidebarInset>
            <MobileToolbar isOwner={isOwner} view={view} unread={alerts.unreadCount} onNavigate={navigateToolbar} />
            {isOwner && (
              <>
                <PaymentOverrideForm
                  onContinue={openWorkflow}
                  onOpenChange={(open) => {
                    setPaymentOverrideOpen(open);
                    if (!open) setPaymentReviewRentalId("");
                  }}
                  open={paymentOverrideOpen}
                  initialEventId={paymentReviewRentalId}
                  reviewRentals={
                    paymentReviewRentalId
                      ? rentals.filter((rental) => rental.id === paymentReviewRentalId)
                      : reviewRentals
                  }
                />
                <StripeMatchForm
                  initialPaymentId={stripeMatchPaymentId}
                  onContinue={openWorkflow}
                  onOpenChange={setStripeMatchOpen}
                  open={stripeMatchOpen}
                  payments={payload.unmatchedStripePayments ?? []}
                  rentals={rentals}
                />
                <GithubWorkflowDialog
                  access={payload.workflowAccess}
                  onOpenChange={setWorkflowOpen}
                  open={workflowOpen}
                  request={workflowRequest}
                />
              </>
            )}
          </EmployeeEngagementProvider>
        </SidebarProvider>
      </TeamProfilesProvider>
    </TeamRosterProvider>
  );
}
