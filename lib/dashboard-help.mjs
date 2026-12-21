// Keep instructions aligned with the feature's current UI. Owner articles are
// filtered before search, category counts, and rendering.
// One date per article, with no overlapping precedence rules.
const articleUpdates = new Map([
  ...["review-customer-payment", "appointment-pay"].map(id => [id, "2026-12-21"]),
  ...["record-payout", "rental-details", "rental-balance-alert", "team-rentals", "earnings"].map(id => [id, "2026-12-20"]),
  ...["quick-sign-in", "studio-calendar", "edit-guidelines", "payroll-reminders", "next-work", "daily-actions", "external-apps", "vault-upload"].map(id => [id, "2026-12-17"]),
  ...["team-payouts", "rental-pay-rates"].map(id => [id, "2026-12-16"]),
  ["block-time", "2026-12-16"],
  ...["review-rental-requests", "assign-rental"].map(id => [id, "2026-12-09"]),
  ["manual-pay", "2026-12-05"],
  ...["booking-types", "schedule-layout", "appearance"].map(id => [id, "2026-12-01"]),
  ["remove-rental-person", "2026-11-24"],
  ...["studio-tasks", "studio-task-employee"].map(id => [id, "2026-11-20"]),
  ...["paycheck-processed", "short-forms"].map(id => [id, "2026-11-18"]),
  ...["rental-deduction-start", "send-team-notification"].map(id => [id, "2026-11-17"]),
  ...["organize-settings","guidelines", "event-planner", "team-visibility", "alerts-inbox", "accept-rental", "temp-check", "team-availability", "preferred-days"].map(id => [id, "2026-11-16"]),
  ...["calendar-meaning", "override-conflict", "creative-manage"].map(id => [id, "2026-11-13"]),
  ...["profile-icon", "find-page", "pull-refresh", "install-iphone", "fix-sign-in", "notification-delivery", "quiz-push", "enable-alerts", "owner-alerts", "notifications-not-allowed", "google-setup", "apple-calendar", "google-connect", "button-feedback", "home-layout", "team-accounts", "updates"].map(id => [id, "2026-11-09"]),
  ...["calendar-rental-sync", "sync-data"].map(id => [id, "2026-12-10"]),
  ...["daily-quiz"].map(id => [id, "2026-11-10"]),
  ...["unapproved-appointments"].map(id => [id, "2026-11-02"]),
  ...["rental-checklist"].map(id => [id, "2026-10-28"]),
  ...["owner-finances"].map(id => [id, "2026-10-20"]),
  ...["creative-submit", "manage-stars"].map(id => [id, "2026-10-19"]),
  ...["advance-review"].map(id => [id, "2026-10-18"]),
  ...["team-hours", "smoothstars"].map(id => [id, "2026-10-17"]),
  ...["switch-account", "fix-alerts", "advance-balance", "match-stripe", "studio-info", "edit-resources"].map(id => [id, "2026-10-16"]),
]);
/**
 * @param {string} id
 * @param {string} title
 * @param {string} category
 * @param {string} summary
 * @param {string[]} steps
 * @param {string} keywords
 * @param {'all' | 'owner' | 'employee'} [role]
 */
const article = (id, title, category, summary, steps, keywords, role = 'all') => ({
  id, title, category, summary, steps, keywords, role, updated: articleUpdates.get(id) ?? '2026-10-16',
});
export const HELP_ARTICLES = [
  article('studio-calendar', 'How do I see open studio time or request a rental?', 'Schedule & availability', 'Open Schedule and choose Request Work to see bookings and gaps in Studio A and Studio B.', [
    'Pick a date, use the arrows, or swipe across the bookings. Open time lists gaps during studio hours, noon to 10 PM Eastern. A booking with an unconfirmed room is left out of both rooms’ open time.',
    'Choose Days with available rentals to jump to openings. Tap Request beside a rental you can cover in full. Show all brings back other bookings. Awaiting approval means Smooth has your request. Once approved, the rental shows Confirmed and you receive a Rental confirmed alert.',
  ], 'room free available gaps availability photoshoot package shifts volunteer sign up shared calendar request work rental', 'employee'),
  article('review-rental-requests', 'How do I review requests to work a rental?', 'Manage the studio', 'Open Team Schedule or the rental request alert to review interested team members.', [
    'Under Rental work requests, choose Review request next to the person. Check the time and select Approve & confirm. Their request counts as their acceptance, and both schedules show the confirmation.',
    'Choose Decline to let a person know. Confirming a person closes the rental to other requests.',
  ], 'staff staffing approval employee volunteer unassigned rental reviews request', 'owner'),
  article('booking-types', 'How do I tell a rental from a photoshoot package?', 'Schedule & availability', 'Booking labels use an icon, color, and text so you can recognize the type at a glance.', [
    'Studio Rental has a blue studio icon. Photoshoot Package has a purple camera icon. Look for these labels on Home, offers, Schedule, and Appointment details.',
    'The label follows the booking name, including Christmas rentals and photoshoots. It is separate from Accepted, Awaiting response, and payment status. Studio task shifts keep their own shift wording.',
    'In the owner calendar, tap Rentals or Photoshoots in the compact guide to show only that type. The selected type is highlighted. Tap it again or choose All to reset; Filters → Clear filters also resets the type.',
    'The type filter works across Month, Week, Day, and List and combines with search, teammate, and staffing-status filters. Counts and calendar dots follow the selection. Specific types hide shifts and availability blocks; All bookings restores them. Bookings that cannot be identified as a rental or photoshoot keep a neutral Booking label. Check the full booking name for video, editing, or other work.',
  ], 'booking type rental photoshoot package camera studio icon blue purple christmas holiday distinguish labels filter guide show only hide category'),
  article('rental-deduction-start', 'How do I exclude rentals from before someone joined the team?', 'Team', 'Save a personal start date for payroll rental deductions.', [
    'Open Team → People. On the person’s card, choose Edit beside Rental deduction start.',
    'Enter their Team start date and choose Save date. A rental must start on or after both this date and the studio’s September 25, 2026 cutoff to reduce pay. Dates use Eastern time.',
    'Payouts recalculates from the saved date, and later Calendar syncs keep the same cutoff. Blank uses the studio cutoff. This setting controls rental deductions; it does not change earned work, rates, or team visibility.',
    'Saved payment receipts stay intact. If a rental was already deducted before the new start date, it appears as Review in Rental deductions so its earlier settlement can be reconciled separately.',
    'If another device saved a change, choose Reload team, check the current date, and save again.',
  ], 'hire hired joining employment start date before team personal rental deduction cutoff eligibility', 'owner'),
  article('team-visibility', 'How do I hide or reactivate a team member?', 'Team', 'Use the Active switch without deleting their account or history.', [
    'Open Team → People and turn Active off on their card. They leave everyday team lists, availability, and suggested staffing.',
    'Turn on the Include Inactive switch to see hidden members or select one manually. Turn Active on to restore them.',
    'Existing assignments, sign-in access, past work, and payment records stay saved. Payouts keeps inactive members with money still owed visible.',
  ], 'hide inactive active disable pause resigned seasonal team restore reactivate', 'owner'),
  article('studio-tasks', 'How do I schedule studio work without a rental?', 'Scheduling', 'Schedule a Studio Tasks shift with responsibilities and agreed pay.', [
    'Open Schedule → Schedule Work and select Studio Tasks under Work Type.',
    'Enter a Shift Title, start and end time, tasks, employee, and hourly rate or flat amount. Review the total shift pay.',
    'For past work, enter the original times and agreed pay. Confirm the person completed the shift, then choose Record & Add Pay. The shift and earnings are saved together once; no payment is recorded. Any time conflict still needs your approval.',
    'For a shift already in progress, confirm the person is working and choose Record Shift. Use Complete & Add Pay after it ends.',
    'For future work, choose Schedule Shift. The employee receives a New shift alert labeled Shift and can accept or decline in Schedule. Conflicts need your explicit override.',
    'After the shift ends, open Shifts to Complete or the shift details and choose Complete & Add Pay. Confirm the tasks were completed to add earnings once.',
    'Record the actual payment separately in Payouts. To change an upcoming shift, choose Cancel Shift and schedule a replacement. No rental or rental commission is created.',
  ], 'studio tasks cleaning organize equipment prep setup shift hourly flat non rental schedule work', 'owner'),
  article('studio-task-employee', 'How do I respond to a Studio Tasks shift?', 'Scheduling', 'Studio Tasks are scheduled work outside rentals.', [
    'Open Schedule or the New shift notification to review your times, tasks, and agreed pay. Shift alerts are labeled Shift, separately from rental alerts.',
    'Choose Accept Shift before it starts, or decline if you cannot work. Ask Smooth about changes or conflicts.',
    'If Smooth records an earlier completed shift, it is already confirmed. Open its Shift completed alert to review Earnings; no acceptance is required for past work.',
    'After the shift, Smooth confirms completion. The agreed amount then appears in Earnings; payment is tracked separately.',
  ], 'studio tasks shift cleaning setup hourly pay accept work', 'employee'),
  article('organize-settings', 'How do I find a setting?', 'Getting started', 'Settings groups related controls into short lists.', [
    'Personal contains Your icon, Dark mode, Notifications, and Quick sign-in. Change Dark mode directly, or choose a row to open its controls.',
    'Connections contains Google Calendar and Apple Calendar. Support contains Studio info and Help. Owners also see Studio controls and Data sync.',
    'Use Search settings to find a control by name or a word such as photo, alerts, or passkey. Clear the search to show every group.',
    'Choose Settings with the back arrow to return to the list. Your search and position are kept, and drafts stay available while moving between settings.',
  ], 'settings preferences organize account personal studio connections support search find controls'),

  article('profile-icon', 'How do I change my profile icon?', 'Account & notifications', 'Use your colored initial or a photo throughout the dashboard.', [
    'Open Settings → Your icon. Choose Color & initial to edit one or two letters and choose a color swatch or Custom color. Use default icon restores your original color and initial. Choose Photo to use a picture.',
    'Choose photo opens your device’s photo picker. Review your circular icon preview, then choose Save icon. Cancel keeps your previous icon.',
    'Your icon follows your account across devices and is visible to the team in alerts, schedules, person pickers, team lists, and payouts. Each person changes only their own icon.',
    'If another device changed your icon first, reload your profile and choose again. A failed save keeps your draft so you can retry.',
  ], 'avatar profile photo picture initial icon account image'),
  article('rental-pay-rates', 'How do I change a team member’s rental pay rate?', 'Manage the studio', 'Edit hourly rental rates and rental percentages in Settings.', [
    'Open Settings → Rental pay rates. Choose Edit next to the person.',
    'Choose Hourly or Percentage, enter the amount, and select Save rate. Use up to two decimal places. Cancel leaves the saved rate unchanged.',
    'The new rate applies to studio rentals starting after the save, including upcoming rentals already booked. A rental already started keeps its earlier rate, even if it ends after the change. Other work and recorded payments are unchanged.',
    'The rate saves immediately in Settings. Earnings recalculate with the next studio sync, normally checked every five minutes. Use Settings → Data sync → Sync now when you need to request an earlier import.',
    'For an appointment that already shows a missing rate, open Payouts, find the team member, and choose Review missing rates.',
    'Named studio set rentals use the studio rental rate. Expand Rate history while editing to review recent changes. Each entry shows the rate and when it began.',
    'If saving fails, your entry stays available to retry. If another device changed the rate, choose Reload rates, review the current rate above your entry, then save again. Only Smooth can view or edit team rates here.',
  ], 'new hires compensation hourly rate rental pay edit change percentage wages confirm missing rate', 'owner'),

  article('daily-actions', 'How do I use Home as my daily action list?', 'Manage the studio', 'Start with today’s rentals, pending responses, and decisions.', [
    'Choose Upload Content under a live appointment to open that booking in the Content Vault. For other dates, expand Upload Content and choose the appointment.',
    'Today’s action list shows up to three current or upcoming bookings and shifts. After the last one ends, it shows the three most recent. Choose View full day to see every entry for today, or tap a row for details.',
    'Expand Upcoming staffing to review future bookings awaiting responses or needing crew.',
    'Needs your decision lists creative submissions and offers, followed by payment reviews. Open the exact item to review it.',
    'Financial summary and Financial reports start collapsed. Their contents load when first opened; Team hours still includes earlier weeks.',
    'Your custom Home order is preserved. Edit layout or Reset to default to put daily work first.',
  ], 'home daily actions today pending accept review task decisions finance collapsed', 'owner'),
  article('short-forms', 'Where are the optional fields in a form?', 'Getting started', 'Fill in the main fields first, then expand More options when needed.', [
    'Date and time fields keep their calendar or clock icon centered. Tap anywhere in the field to open its picker.',
    'Dropdowns share one menu style throughout the app. Choose an option by tapping its row, or use arrow keys and Enter. Type to jump to a matching option; Escape closes the menu without changing the selection. Date and time controls open your device picker.',
    'New shifts, rental offers, pay entries, and owner availability forms start without a selected person. Tap the person picker and choose a full row; editing keeps the existing person.',
    'Form fields fit their container and move to one column when space is limited. Picker labels and action text can wrap. Scheduling forms keep a gap between the person picker, availability message, and notification hint. Use More options for creative briefs, reference links, assignment instructions, availability repeats and notes, pay notes, or event location and notes. Assignment, availability, Add pay, and Record payment forms keep their main actions visible while you scroll through the fields. Preferred time and Block time use matching sheets on mobile: drag the handle down or choose the same close button to dismiss.',
    'Choose the main action to save. Saving… means the request is running; Saved confirms it completed. If a request fails, your entries stay in the form so you can review the error and try again.',
  ], 'forms optional more options blank person selector saved saving retry'),
  article('event-planner', 'How do I decide who to send to an event?', 'Schedule & availability', 'Event Planner combines event coverage, studio bookings, and the available crew for each day.', [
    'Event Planner is hidden by default. Enable Show Event Planner in Settings under Studio on this device. Turning it off hides its sidebar link and preserves saved plans. Open Event Planner from the sidebar to start on today in studio time. Returning to the app also opens today unless a form is open. Choose another date or a day in the week strip to browse events, Calendar bookings, and studio tasks; background data updates keep your selected day.',
    'Events, Calendar bookings, and studio tasks appear only under the day they start, even when they end after midnight. Day counts follow that same rule. Availability and crew conflicts still cover the full overnight time window.',
    'The page starts with Add event and Crew availability, followed by the calendar and daily crew summary.',
    'On a phone, use Day’s events and Crew today to switch views without scrolling past the full roster. The whole week fits across the date strip.',
    'Choose Add event to enter its times, location, notes, and the number of people needed. On phones, the form opens as a sheet with a pull-to-close handle. Event starts and Event ends each have separate Date and Time fields. For an overnight event, choose the next day as the end date. Complete both end fields, or leave both blank for End TBD. Type a whole number in Crew needed, or leave it blank to decide later.',
    'Open Plan crew on an event. Type the crew size into People needed; you can enter more than two. Changing the number keeps your selected people; deselect someone before saving a smaller crew than the number already selected. Set the actual Coverage starts and Coverage ends. Available, Check details, Availability unknown, and Conflict explain each candidate. Known conflicts show their reasons. To include that person anyway, choose Override & add, then Save crew plan. Override & keep reviews a conflict for someone already selected.',
    'An override applies to one person and the conflicts shown for that event’s coverage. Conflict overridden remains visible with the original reasons. Deselecting the person removes the override. Changed coverage or conflicts require a fresh review; overriding a plan does not change availability, Calendar bookings, or work offers.',
    'Event times, availability details, and crew conflict messages use 12-hour AM/PM times, such as 6:05 PM. Midnight is 12:00 AM and noon is 12:00 PM.',
    'In Plan crew, select Add myself (Smooth) and choose Save crew plan when you want to attend. It is optional: availability never selects you or adds you to the suggested crew. Your name appears in the planned crew only after you select yourself and save. Recorded unavailable time, bookings, and other event plans still flag conflicts.',
    'Choose your crew and Save crew plan. These are private planning choices; Team Schedule sends actual work offers when you are ready. A plan is not an employee acceptance or a payroll entry.',
    'Open Crew availability to add guests or date-specific notes. Crew today and availability notes list team members and guests, with Smooth omitted. Include Inactive restores paused people. Existing crew choices remain visible when you edit an event; Add myself still lets Smooth join manually. Live dashboard blocks, work preferences, accepted Calendar jobs, pending offers and other planned events are checked too. New bookings can create a conflict with an older plan; review the red conflict indicator.',
    'Use Edit to change or archive an event. Open More filters and turn on Include archived events to reveal it again. Open Import & export at the bottom for Export plan backups or Import plan; imports retain matching entries already saved and return the calendar to today.',
    'The planner saves across devices. Use Refresh event planner to check for newly saved availability or plans. Correct a field validation error and save again without reloading. Invalid coverage times show an error until corrected. Closing Crew availability resumes background updates. If a server save fails or another device changes it while you are editing, use Reload planner and review the current plan before retrying. Reimporting the same plan keeps saved matching entries.',
  ], 'event planner homecoming coverage staff staffing crew assign guests availability who send crew size number people double booking overlap day overnight midnight invalid date time safari', 'owner'),
  article('find-page', 'How do I find my way around?', 'Getting started', 'Every successful sign-in opens Home, including password and quick sign-in. The sidebar groups the rest of the dashboard by what you need to do.', [
    'Swipe right from the left edge to reveal the sidebar. It follows your finger; release to open, or reverse a short drag to cancel. Swipe left across the menu to close it. Vertical scrolling keeps sidebar icons in their normal color and does not select a page; form controls keep their normal behavior.',
    'On a phone, the floating toolbar starts with Home and puts Schedule in the middle, followed by Alerts and your payment page.',
    'Choose a different toolbar tab to open its page immediately; its information updates quietly, without scrolling the previous page first. Tap the tab you are already viewing to glide to the top and refresh with a small indicator over the page. Scrolling or touching the page during the glide stops it.',
    'You can also press on a tab and slide across the toolbar. The highlight follows your finger; release on the tab you want to open. Moving well away from the bar cancels the slide.',
    'Home keeps your time-of-day greeting on one line, adjusting its size to the available width. Tap the three-line menu icon at the top left for the full sidebar; choosing a page closes it. Settings is at the bottom of the sidebar.',
    'You can also swipe right, starting just inside the left edge of the page, to open the sidebar. Swipe on the page background rather than a form field or a horizontally scrolling calendar. Swipe left across the open sidebar to close it, including over a navigation row; the swipe will not open that page. You can also close it with the X, by tapping outside, or by choosing a page.',
    'Short downward scrolls keep the toolbar visible. After longer downward travel, it slides below the screen. Scroll up or return to the top to bring it back; keyboard focus also reveals it. The sidebar and its dimmed background open and close together; releasing a swipe keeps the background steady. The toolbar has a separating shadow in both light and dark mode.',
    'Scroll inside the sidebar to reach more pages; the logo and Settings stay in place. Only your current page stays highlighted as you scroll. Work contains your schedule, availability, creative work, and earnings.',
    'Resources contains Studio Guidelines and Rental Checklist. Settings stays at the bottom.',
    'Productions and Content Vault open separate apps. Their external-link icon marks them as destinations outside this dashboard.',
  ], 'menu three lines hamburger toolbar bottom bar tabs navigation mobile phone page sidebar home resources external links more work alerts payouts earnings swipe right left close dismiss slide drag finger gesture press release settings hidden disappeared scroll up down top left'),
  article('pull-refresh', 'How do I pull down to refresh the dashboard?', 'Getting started', 'On a phone, pull down from the top of a page to reload its latest data while staying signed in.', [
    'The signed-in dashboard also checks for saved data quietly every 30 seconds while visible, when you return to the app, and when your connection returns. These checks keep your page, scroll position, filters, and form entries in place without a refresh animation. Updates wait while an editor or picker is open, then continue on the next check. If offline, the last loaded data stays visible.',
    'Scroll to the very top, then pull down on the page background, a card, or a button until you see Release to refresh. Let go to refresh; release earlier to cancel.',
    'A brief Refreshed confirmation appears when the latest available data has loaded, then the page quickly slides back into place. Your page, filters, and checklist progress stay in place.',
    'A refresh reads the latest saved appointment and payment data along with live work, alerts, and the open page’s information. Calendar and Stripe imports still run on their five-minute schedule, and their data updates do not wait for an app release.',
    'Tap the active mobile toolbar tab to glide to the top and refresh in one motion, without a second downward shift. Changing to another tab updates its information quietly. Your device’s Reduce Motion setting skips the glide.',
    'If some updates cannot load, the last available information stays visible. Check your connection and pull again.',
    'Close the sidebar or any open dialog first. Text fields, selectors, and scrolling calendars keep their normal gestures. Tapping a button still activates it; dragging down from it refreshes without pressing it.',
    'Background schedule checks pause while an editor or picker is open, including if it opens during a refresh. After closing it, updates resume on the next background check. A manual reload still loads the latest schedule when you request it.',
  ], 'pull down refresh reload update latest data mobile iphone phone swipe stale offline retry sync signed in automatic background quiet minute return resume'),
  article('install-iphone', 'How do I put the dashboard on my iPhone Home Screen?', 'Account & notifications', 'Use the Home Screen app for quick access and iPhone push notifications.', [
    'Open dashboard.smoothstudios.co in Safari.',
    'Tap Share (it may be inside Safari’s page menu), then Add to Home Screen. Keep Open as Web App on if shown, then tap Add.',
    'Open the new Smooth Studios icon and sign in.',
    'Open Settings → Notifications and choose Enable on this device.',
  ], 'iphone ios apple safari install download app home screen push notifications'),
  article('quick-sign-in', 'How do I set up Face ID or quick sign-in?', 'Account & notifications', 'Quick sign-in uses a saved passkey and your device’s own unlock method.', [
    'Sign in with your dashboard account and password first. The compact sign-in card keeps its actions, version, and privacy link together.',
    'Open Settings → Quick sign-in and choose Create a passkey.',
    'For password autofill on your own device, choose Save to password manager if offered. Approve any browser prompt. Check the entry in your password manager. Other browsers may offer to save the password when you sign in.',
    'Follow the device prompt to create or save the passkey. The available unlock method depends on your device.',
    'Use Test quick sign-in in Settings to check it. The dashboard does not create a separate four-digit app PIN.',
  ], 'faceid face id fingerprint biometrics pin four digit 4 digit password passkey faster login quick sign in'),
  article('fix-sign-in', 'What if Face ID or quick sign-in fails?', 'Account & notifications', 'You can return to password sign-in and reconnect the saved passkey.', [
    'On the failed sign-in screen, choose Use password.',
    'After signing in, open Settings → Quick sign-in.',
    'Choose Reconnect saved passkey and select the passkey for this account.',
    'Use Test quick sign-in. If the device cannot use that passkey, use the new-passkey option in Settings.',
  ], 'faceid broken not working login error recover reconnect passkey password unavailable'),
  article('switch-account', 'How do I sign in to a different account?', 'Account & notifications', 'Use the account switch below quick sign-in when this device remembers someone else.', [
    'On the sign-in screen, choose Sign in to another account.',
    'Select your own account and enter its password.',
    'If you are already signed in, use Log out at the bottom of the sidebar first.',
    'Logging out turns off this account’s push notifications on that device. Enable them again after signing back in.',
  ], 'switch account wrong name remembered login logout log out sign out shared device'),
  article('alerts-inbox', 'Where can I see my notifications and unread alerts?', 'Account & notifications', 'Alerts keeps your shifts, rental updates, creative work, and quiz reminders together, even if a push was missed.', [
    'Open Alerts in the mobile toolbar or sidebar. On desktop, you can also use the bell at the top. The badge shows your unread count.',
    'Switch between All and Unread. Swipe over alert rows to scroll; sliding does not activate an alert or show a sticky hover highlight. Each compact activity row has a person’s chosen photo or colored initial, or an update icon. Small colored status icons and category labels distinguish shifts, rentals, confirmations, cancellations, attention needed, payments, availability, creative work, and quizzes. Each row includes a name and timestamp, a clear title, and a quieter preview. Unread alerts use a bold title and small unread dot; read alerts stay quieter. Tap it to open the related work with its current status; quiz reminders open today’s quiz on Home.',
    'Opening an alert marks it read, including when you tap its phone notification. Read status stays with your account after signing out and signing back in. Receiving a notification without opening it leaves it unread. Unread badges update after the related page opens. Use its More menu to mark it read without opening it. The Options menu at the end of the toolbar offers Mark all read to clear the alerts available at your last refresh, or Mark all unread to revisit your saved alerts, including earlier pages. Both bulk actions apply to your own inbox through the latest loaded snapshot; deleted alerts stay deleted. Reading an offer does not accept it.',
    'You can switch tabs while an alert deletion, Undo, or Mark all action finishes. Confirmed changes still update your unread badge; return to Alerts to use Undo for the latest deletion.',
    'Alerts open in one newest-first timeline. Smooth can choose Options → Grouped by person for named sections, or Newest first to return to time order. Recent alerts show Just now, minutes ago, or hours ago; older alerts show their date and 12-hour studio time. The exact arrival time is available to screen readers and in the timestamp tooltip. Use Load more for earlier history.',
    'Choose the row’s More → Delete to remove an alert from your inbox across devices. Use Undo in the Alert deleted notice to restore your most recent deletion while that notice is available. Deleting an alert keeps the related booking, task, or quiz available.',
    'On phones, All/Unread, the reminder icon, and Options share one row. Smooth can open Options → Delivery status to check notification delivery.',
    'Tap a studio reminder to open its related rental, assignment, or page directly. Availability reminders open Availability, Calendar connection reminders open Settings, and schedule reminders open Schedule. A custom message sent to Inbox opens its full message instead. An assignment reminder does not accept the offer. Read status and deletions follow your account across devices. Each person manages only their own inbox. The inbox works with push notifications turned off; enable push separately in Settings → Notifications.',
    'Phone notifications open their related tab while you are signed in. If you need to sign in first, Home opens; use Alerts to open the related item. Availability changes open Availability; rental offers open Schedule; creative updates open Creative Work. Times use studio time without an EDT or EST label. The iPhone may add its own app-name subtitle, which the dashboard cannot hide.',
    'History starts with this update; older delivered pushes cannot be recovered. Earlier quiz reminders remain in history, but do not reopen expired questions. Use Load more for older alerts.',
  ], 'alerts notification history inbox unread mark all unread mark all read reset bell toolbar messages missed read all archive saved notifications delete remove undo restore more actions'),
  article('notification-delivery', 'How do I know whether an employee received an alert?', 'Manage the studio', 'Alerts → Options → Delivery status shows evidence separately for each person.', [
    'Open Alerts → Options → Delivery status. Choose Everyone or a person. Review registered devices and recent alert rows.',
    'Received on device means the phone or browser handled that alert. Opened means the employee tapped the phone notification or opened that alert in the app; it does not prove they read the whole message.',
    'Sent · receipt unconfirmed means the push service accepted the message, but no device receipt has arrived. Registered devices alone do not prove delivery. Older alerts remain unconfirmed unless there is evidence.',
    'Retrying means a temporary delivery problem is being retried automatically. Needs attention can mean an expired subscription or a rejected push. No push device means the employee needs to enable notifications from their device.',
    'Employees should reopen the updated app once to update its notification handler. New receipt status then appears automatically. Focus and phone settings can still silence alerts; saved alerts remain available inside the app.',
    'Mark all read does not create an Opened receipt. Status refreshes while this panel is open; checking it never sends a test alert.',
  ], 'delivery delivered received opened sent verified receipt employee notifications push reliability retry phone status', 'owner'),
  article('quiz-push', 'How do I get Quiz Time notifications?', 'Account & notifications', 'Quiz Time reminds employees when their next Daily Quiz question becomes available.', [
    'Enable notifications on this device in Settings → Notifications. On iPhone, use the installed Home Screen app.',
    'Open your dashboard to start that day’s quiz. Later questions become available at least two hours apart, up to three questions per day.',
    'If the next question has not already been shown or answered, a Quiz Time push is queued when the reminder service checks. Keep notifications enabled; you can close the app without logging out.',
    'Tap the push or open the reminder in Alerts to go to Daily Quiz on Home. A reminder does not award points or submit an answer.',
    'No reminders start a new day for you before you visit. Device notification settings and Focus can delay or hide a push; Alerts keeps the reminder available.',
  ], 'quiz time push notification creative question reminder daily next two hours', 'employee'),
  article('enable-alerts', 'How do I turn on notifications?', 'Account & notifications', 'Manage device notifications in Settings → Notifications.', [
    'Open Settings → Notifications.',
    'Choose Enable on this device, then allow the permission prompt.',
    'Choose Send test to check delivery on the device you are using.',
    'You can receive rental and task offers and Quiz Time reminders when the next Daily Quiz question is ready. Find saved notifications in Alerts. Closing the app keeps notifications enabled; logging out disables them.',
    'When the app can confirm an alert reached your device or you open it, Smooth can see that delivery status. This does not confirm you read the full message.',
  ], 'notifications push alerts enable turn on bell messages rental task quiz reminder', 'employee'),
  article('send-team-notification', 'How do I send a rental or studio task reminder?', 'Manage the studio', 'Choose a reminder for a real rental or a common studio task, or write a custom message.', [
    'Open Alerts and choose Send reminder, shown as a bell-plus icon on phones. The same button is available in Team → People.',
    'On a phone, scroll up or down inside the composer to review the reminder. Close and Send stay at the bottom while the message stays within the popup.',
    'Choose Rental response to select a future studio rental offer awaiting an app response. Its recipient and message are filled in from that offer. You can also open a pending assignment in Schedule and choose Remind.',
    'Choose Upcoming rental to select a current future booking and its confirmed team. Confirmed people have accepted in the app or Google Calendar; a pending invitation alone does not count. Review or narrow the selected recipients.',
    'Choose Update availability, Connect Calendar, or Refresh schedule for a filled-in studio task reminder, then select the people. Availability opens Availability, Google connection opens Settings, and schedule reminders open Schedule. Use Edit message to adjust the wording.',
    'Choose Paycheck processed to select team members and an ETA date. The preview shows the exact arrival message and opens Earnings. This sends an update without changing payment records.',
    'Choose Custom message to write any title and message and select the page it opens. Switching reminder types keeps your custom draft available.',
    'Review the people and Message preview, then choose Send. Rental details are checked again before sending. If the booking or team changed, choose Use latest details and review it again, or choose another current rental.',
    'Expand Last 20 sent to review recent messages. A successful send confirms the reminder was saved in each person’s Alerts and queued for enabled devices; it does not confirm that they read it or that their phone displayed it.',
    'Wait five minutes between reminders for the same assignment. A person can receive up to five general notifications in five minutes. Retrying an unconfirmed send with unchanged contents does not create a duplicate.',
    'Use Alerts → Options → Delivery status to check each recipient’s delivery evidence and any retry or setup issue.',
  ], 'send notification message remind reminder rental studio task availability sync connect google calendar refresh accept pending team people staff alert broadcast choose recipients sent history custom template preset', 'owner'),
  article('payroll-reminders', 'How do I get a reminder to pay the team?', 'Earnings & advances', 'Set an owner reminder for every other payday.', [
    'Open Payouts → Payroll reminders and turn on Remind me every two weeks.',
    'Home shows the same two-week work period for everyone. A Monday payday covers work through the Sunday eight days earlier. Holiday deposits move earlier without shifting the period. In Payouts, open Next three paydays to plan ahead.',
    'Select Use period end or choose Work completed through and Review team pay to check all outstanding balances, including earlier unpaid work. Resolve held amounts before paying. Export worksheet is for review only.',
    'Use Check Gusto contractor payments to read payments from the local Gusto CLI with a one-time code or a JSON file. Confirm the contractor, wages and payment status in Gusto. Use Review payment to record money after it is sent.',
    'Choose the next scheduled Monday. Open Schedule details to check Gusto processing time. For the first period, set First unpaid workday to the day after the last paid workday. Check Work covered, Submit in Gusto and Team gets paid before choosing Save reminders.',
    'On the submission day, look for an alert at noon Eastern in Alerts or on a device with push enabled. Confirm the estimated 7 PM Eastern cutoff and submit the payments in Gusto. The reminder opens Payouts.',
    'When payday falls on a bank holiday, the reminder uses the preceding business day for deposits. The following cycle keeps its original weekday. Return to Payroll reminders to change or turn off the schedule.',
  ], 'gusto submit payroll biweekly every other week pay team owner reminder direct deposit deadline holiday payday', 'owner'),
  article('paycheck-processed', 'How do I notify the team that a paycheck is processing?', 'Earnings & advances', 'Send a manual paycheck update with an expected arrival date.', [
    'Open Payouts → Paycheck processed. You can also open Alerts or Team → People → Send reminder and choose Paycheck processed.',
    'Select one or more team members. Select all chooses everyone currently shown; Include Inactive on Payouts lets you include paused members when needed.',
    'Tap the ETA date field or its centered calendar icon, then choose today or a future date. Each person receives: Your paycheck has been processed. ETA: followed by the selected date.',
    'Review the recipients and Message preview, then choose Send. The update is saved in their Alerts, opens Earnings, and is queued for devices with notifications enabled.',
    'This sends a message only. Use Record payment separately to update balances. Expand Last 20 sent to review messages; retry an unchanged unconfirmed send to avoid a duplicate.',
  ], 'paycheck processed processing payroll eta expected arrival date deposit payday notify notification payment in transit manual send pay', 'owner'),
  article('owner-alerts', 'How do I receive employee acceptance notifications?', 'Account & notifications', 'Your notification controls are in Settings → Notifications.', [
    'Open Settings → Notifications.',
    'Choose Enable on this device and allow the device prompt. Use Send test to check delivery.',
    'Employee acceptance or decline alerts identify the person and assignment. Open the assignment to review its saved response.',
    'An alert is a reminder; the accepted status on the assignment is the confirmation.',
  ], 'notifications push owner smooth acceptance decline employee response alerts', 'owner'),
  article('fix-alerts', 'Why am I not getting notifications?', 'Account & notifications', 'Check the same device where you want to receive alerts.', [
    'On iPhone, open the installed Home Screen app. A normal Safari tab may not offer push notifications.',
    'In Notifications, check the device status. Enable or reconnect the device, then choose Send test.',
    'If you see “Notifications were not allowed”, search Help for that message to find permission and iPhone reinstall steps. Also check Focus or Do Not Disturb.',
    'If the service could not be reached, reconnect to the internet and retry. Open Alerts to check saved notifications and respond to assignments while fixing push delivery.',
  ], 'notification denied not allowed failed could not reached missing test alert iphone focus do not disturb'),
  article('notifications-not-allowed', 'How do I fix “Notifications were not allowed”?', 'Account & notifications', 'Allow notifications in your device settings. If the iPhone app is still blocked or missing, try removing it and adding it again.', [
    'On iPhone, open your phone’s Settings → Notifications and select Smooth Studios (or the name you used when adding the app). Turn on Allow Notifications, then return to the dashboard and try Enable on this device.',
    'If the app is missing from that list or still blocked, try removing and re-adding the Home Screen app. First save any unfinished edits and make sure you have your dashboard password; you may need to sign in and reconnect quick sign-in afterward.',
    'Touch and hold the Smooth Studios Home Screen icon, then choose the option to delete or remove the web app and confirm.',
    'Open dashboard.smoothstudios.co in Safari. Tap Share (it may be inside the page menu) → Add to Home Screen. Keep Open as Web App on if shown, then tap Add.',
    'Open the newly added icon, sign in, and go to Settings → Notifications. Choose Enable on this device, then Allow when asked.',
    'Choose Send test to check delivery. If notifications are enabled but nothing arrives, check Focus or Do Not Disturb and the app’s alert settings.',
    'On other devices, allow Notifications for dashboard.smoothstudios.co in your browser’s site permissions and allow the browser’s notifications in device settings. Reload the dashboard and enable notifications again.',
    'If you only dismissed the permission prompt, tap Enable on this device again and choose Allow. You can still view and accept assignments in the dashboard while fixing notifications.',
  ], 'notifications not allowed denied blocked permission dont allow declined iphone ipad ios apple safari delete remove reinstall readd re-add add again home screen reset fix recover'),
  article('appearance', 'How do I switch between light and dark mode?', 'Account & notifications', 'Dark mode is under Personal in Settings.', [
    'Cards and notices use neutral surfaces and fine separators. Category icons, status labels, and unread indicators explain each item without colored edge stripes.',
    'Open Settings. Dark mode is in the Personal group.',
    'Under Appearance, change the Dark mode switch. The dashboard and phone’s top-bar color follow your choice, and your saved appearance loads on your next visit. If browser storage is blocked, the switch still works for the current session; a new visit starts with your device appearance.',
    'If an iPhone Home Screen app keeps the old status-bar color, close it completely and reopen it after changing appearance.',
  ], 'dark light theme appearance color mode status bar iphone'),
  article('accept-rental', 'How do I accept or decline a rental?', 'Schedule & availability', 'A pending offer needs your response before it is confirmed in the app.', [
    'Open Home or My Schedule and find the offer.',
    'Each offer shows its client or rental name and full date and time. Choose Details for setup information and preparation instructions. Calendar sync expands separately below the response buttons.',
    'Choose Accept rental or Accept Shift if you can cover it, or Decline if you cannot. Smooth receives your response. If an unrelated schedule update arrives while saving, the app checks that the offer is unchanged and retries once. A changed offer must be reviewed again; an already saved response is confirmed without resubmitting it.',
    'If a time conflict blocks acceptance, contact Smooth to review it. Appointment details update automatically, including an approval made while the sheet is open. An approved overlap with another existing offer is recognized from either offer; each rental still needs its own response. Expand the conflict row for any remaining conflicts. After accepting, the saved confirmation replaces the response controls; no second acceptance is needed. Contact Smooth if your plans change.',
  ], 'accept decline rental booking appointment offer invitation assignment pending confirm response', 'employee'),
  article('next-work', 'Where do I see my next assignment and its instructions?', 'Schedule & availability', 'Home shows upcoming work. My Schedule contains the fuller schedule and past responses.', [
    'During a confirmed appointment, tap Upload Content in Happening now to record a clip or upload videos for that booking.',
    'Confirmed by Smooth means Smooth recorded that you are working or worked this rental. You receive an alert and can review the saved record. This does not mean a payment was sent. Upcoming offers still require your own acceptance.',
    'Home starts with your next shift or booking, offers needing your response, and Work to do. The next rental card shows available setup answers such as backdrop color, shoot type, and equipment, plus instructions from Smooth. Choose View Shift, View rental details or View booking details, Accept rental or Accept package, Accept Shift, Accept assignment for creative work, or Submit work to take the next step. The Earnings card below your work shows your current balance and opens the full Earnings page with one tap.',
    'Open My Schedule for all upcoming offers and appointments. Upcoming, Request Work, Past and Availability share one toolbar. The weekly view combines a booking and its app offer into one entry; select the entry to open full details and respond.',
    'Use the Past view to check older appointments and offers.',
  ], 'next upcoming coming up appointment instructions details date time history past work', 'employee'),
  article('preferred-days', 'How do I add days I want to work?', 'Schedule & availability', 'Work preferences tell Smooth when you would like an assignment.', [
    'Open My Availability and choose Add preferred time.',
    'Choose the date and either a full day or specific hours. Add a note if useful.',
    'For a repeating preference, open More options, turn on Repeat every week on this weekday and choose its last date, then save. If a list has more than three entries, use Show N more to see the remaining times.',
    'A preference expresses interest; it does not create or confirm an assignment. You still accept offers separately.',
  ], 'available availability days hours want work preference preferred shift repeat weekly', 'employee'),
  article('block-time', 'How do I block time for class or personal plans?', 'Schedule & availability', 'Blocked time shows a known conflict so it can be considered before work is assigned.', [
    'Times follow the studio’s Eastern time automatically. Weekly blocks keep the same local start and end times across daylight saving changes; a full day can contain 23 or 25 elapsed hours. You do not need to move your blocks by an hour.',
    'Open Availability and choose Block time.',
    'Enter a reason for being unavailable, then the start and end. For one continuous absence, enter your return date and time as the end and leave weekly repeat off. A single block can span up to 366 days.',
    'For a weekly class or recurring commitment, open More options, tap the weekly repeat row, and choose the last date.',
    'Save the block. If another schedule update arrives during saving, the dashboard refreshes and retries once without clearing your entries. If a second update interrupts the save, try again from the same form.',
    'Existing assignments are not automatically cancelled; contact Smooth about any accepted work that overlaps.',
  ], 'unavailable block time off class college school vacation personal recurring weekly conflict availability'),
  article('calendar-meaning', 'What do the accepted checks and pending labels mean?', 'Schedule & availability', 'App responses save immediately; connected Google accounts can also update native Calendar RSVPs.', [
    'Accepted in app means the employee accepted that offer in the dashboard. Their response is saved and they do not need to accept it again, even if a separate Calendar update is still pending.',
    'Calendar accepted means they accepted the Google Calendar invitation.',
    'A pending label means the app offer is still awaiting a response. Receiving a push notification alone does not accept it.',
    'For studio rentals, the app response is copied into the Google Calendar event description after syncing. Google’s own guest RSVP check remains separate.',
    'Open an app offer and select Accept rental or Decline. You do not need a Google Calendar connection to respond. Invitations sent only through Google Calendar are answered there; Smooth can send an app offer instead.',
  ], 'green check tick accepted calendar google rsvp invite verified verification confirmation pending'),
  article('schedule-layout', 'How do I use the calendar views and filters?', 'Schedule & availability', 'Choose the view that makes the day or week easiest to scan.', [
    'Day shows compact booking rows separated by fine dividers, with their type, client, time, and staffing status. Longer bookings do not stretch the row. Week keeps the hourly timeline; Month keeps the calendar grid.',
    'Team Schedule opens in Day. Use the view picker at the top to switch to Week, Month, or List. Tap the + button to Schedule Work.',
    'In Day, swipe left across the bookings for the next day or right for the previous day. Release to change days; a short drag snaps back. Scrolling up or down does not change the date, and swiping over a card does not open it. Filters stay selected.',
    'Tap a date in the day strip, use the arrows, or focus the daily-bookings area and use the left and right keyboard arrows. Tap any booking for full details. Empty days also support swiping. Week leaves space between consecutive bookings and shows simultaneous bookings side by side.',
    'Tap the date heading to open Go to date, choose a date, and confirm. Today in that dialog returns to the current date. Day has one date navigator; Week also has a month navigator on larger screens.',
    'Open Filters to search clients or bookings, choose a team member or staffing status, show availability, or include inactive people. Tap Show bookings to return to the calendar. Active filters appear in a short summary; Clear filters resets them. The All, Rentals, and Photoshoots controls stay directly above the bookings.',
    'Choose Filters → Manage availability to open the availability panel. Everyone starts with collapsed person rows; open a name or use the Team member picker to jump directly to their times.',
  ], 'calendar month week day list agenda filter employee navigation view schedule phone mobile', 'owner'),
  article('team-availability', 'How do I quickly find someone’s availability?', 'Manage the studio', 'Availability keeps everyone in one compact panel with a Team member picker.', [
    'Daily availability shows each person’s status and free hours for the selected day. Availability is limited to studio hours, noon–10 PM Eastern. No blocks or bookings within those hours means available. Expand a person to see their commitments and preferred hours. The person picker and date control share the available width and stack when their container is narrow. Switches scale with text size while keeping their proportions. The date is centered vertically between its arrows. Tap the date to open the date picker, or use the arrows to change days; Today is beside the heading. Expand Edit availability to make changes.',
    'Everyone includes team members only. Smooth is not listed in daily availability, its editor, or the person pickers. Event Planner still offers Add myself when you want to join an event.',
    'Open Edit availability for the detailed editor. Person rows show counts for preferred and unavailable entries.',
    'In Edit availability, tap a person to expand their times. Opening another name collapses the previous editor. Choose a specific person in Team member to open their editor directly.',
    'Each section initially shows three entries. Use Show N more to reveal the rest, or Show less to keep the panel short.',
    'Use Add preferred time or Block time within the person’s expanded row. Smooth can block personal time; work preferences belong to employees.',
    'Turn on the Include past entries switch to add older records to the same person’s list. Returning the picker to Everyone closes the expanded details.',
  ], 'availability person everyone team member jump find compact collapsed accordion preferred unavailable times days work', 'owner'),
  article('calendar-rental-sync', 'How do Google Calendar rental assignments appear in the app?', 'Schedule & availability', 'Rental guests whose invitation address matches a team account sync into the live dashboard schedule.', [
    'Acuity bookings with a certificate code or booking ID can appear on Team Schedule even when Calendar omits the price. Appointment details show “Not listed” until Calendar provides a price.',
    'Add the employee as a guest on the Google Calendar studio rental using their configured invitation email address.',
    'The studio checks every five minutes for a Calendar import. An import can take longer when another one is running. Saved Calendar data can reach the dashboard even while an app release is delayed. The open dashboard picks up fresh data automatically, and returning to the app checks again. You can still pull down to check immediately.',
    'Pending and tentative invitations appear with their Calendar status. Respond to those invitations in Google Calendar; app offers keep their own response controls.',
    'Moving a rental to another time on the same studio date in Acuity keeps the assigned person’s accepted app response. Pending offers stay pending. The next Calendar import updates the saved start and end times, including corrections after the rental has started or ended. Moving the start to another studio date clears the previous acceptance: future dates need a new acceptance, and past dates need review. Hours and earnings use the updated times and existing payment rules.',
    'Confirmed hours and earnings require the existing acceptance and completion rules. A pending Calendar invitation does not add hours or earnings.',
  ], 'google calendar rental guest invite invitation assigned sync pending tentative accepted email roster calendar rsvp duration extend extension extra add time cancelled cancellation', 'owner'),
  article('google-setup', 'How do I enable Google invitations from app assignments?', 'Manage the studio', 'Complete the one-time Google app setup, then connect the account that can edit the studio Calendar.', [
    'Open Settings → Google Calendar → Set up Google Calendar. Enable the Google Calendar API in your Google Cloud project and configure its Google Auth Platform consent screen.',
    'Create a Web application OAuth client with the exact redirect URI displayed in Settings. Download its JSON file and use Upload Google JSON. The file is sent privately to the backend; do not post it in chat or the public repository.',
    'If the Google app is in Testing, add your account and the team as test users. Google test authorizations can expire and require reconnection. Use the Calendar connection privacy link for the Google app’s privacy policy.',
    'Choose Connect Google and approve access using the account that has writer or owner access to the imported studio Calendar. Each employee then connects their own matching invitation account.',
    'If the connection fails, follow the message in the Google Calendar section, then choose Connect Google again. A retry uses your saved setup; do not create another client or upload a replacement unless the message identifies a client-credentials problem.',
    'New Calendar-linked app offers send invitations after connection. Older assignments are not replayed automatically. Events with unrelated guests are held for review before guest-list updates; add or remove that person directly in Google Calendar when prompted.',
    'Acceptances and declines update Google through the employee’s connected account. App responses and alerts still work if Google is unavailable. Background retries run after assignment actions and on the scheduled service check.',
    'Use Update Google setup only when replacing client credentials. Replacing the Google client disconnects linked accounts; upload the same unchanged file to keep them. Disconnect removes your own stored connection.',
  ], 'google oauth setup client json invite send calendar invitation native rsvp authorisation authorization account connect credentials', 'owner'),
  article('apple-calendar', 'How do I see my appointments in Apple Calendar?', 'Account & notifications', 'Subscribe once to a private, read-only calendar that updates when Apple checks for changes.', [
    'Open an appointment, expand Calendar options at the bottom, and tap Apple Calendar. You can also go to Settings → Apple Calendar → Set up Apple Calendar.',
    'Choose Open Apple Calendar and confirm Subscribe or Add. Your link being ready does not mean Apple has finished subscribing; the dashboard cannot verify that final step.',
    'If Calendar does not open, use Copy link. On iPhone, open Calendar → Calendars → Add Calendar → Add Subscription Calendar and paste the link. On Mac, use File → New Calendar Subscription. Choose iCloud when offered to see it on your other Apple devices.',
    'Employees see only their assigned rentals and scheduled work. Smooth sees studio appointments. Pending work is labeled Pending. The feed includes rental details and your assignment instructions; it does not grant access to the dashboard.',
    'Time changes update the same appointment. Removed appointments leave the subscription on its next refresh. Apple controls the refresh interval, so changes may be delayed; check the dashboard for the latest information. On Mac, adjust Auto-refresh in the subscribed calendar’s Get Info settings.',
    'Accept or decline assignments in the dashboard, or respond to Google-only invitations in Google Calendar. Apple subscriptions are read-only and do not change app acceptance or Google RSVPs.',
    'Keep your subscription link private. Under Setup help & options, choose Turn off Apple Calendar sync and confirm Turn off sync to revoke it. Also remove the old calendar subscription in Apple Calendar. Setting up again creates a new link; a changed dashboard password also requires a new subscription.',
    'If your Google calendar already displays these appointments in Apple Calendar, use that calendar to avoid duplicates.',
  ], 'apple iphone ipad mac icloud ical ics webcal calendar subscribe subscription sync rental appointment copy link private revoke disconnect'),
  article('google-connect', 'How do I connect Google Calendar to my app responses?', 'Account & notifications', 'Connect once so accepting or declining a Calendar-linked app offer can update your Google RSVP.', [
    'Open Settings → Google Calendar. Wait for Smooth to complete setup and connect the studio account first.',
    'Choose Connect Google and select the Google account whose email matches your configured Calendar invitation address. Approve the requested Calendar access, then return to the dashboard and sign in if needed.',
    'If connection fails, Settings explains whether to retry, approve missing permissions, or use the invitation account. Retry with Connect Google in the same browser. Smooth handles any studio setup or Calendar-access issue.',
    'Accept or decline the app offer as usual. Your app response saves immediately; its Google status shows the separate background update. Google Calendar accepted means the native RSVP was verified.',
    'When the rental moves to another time on the same studio date, your saved app response stays the same. An accepted rental stays accepted and you receive a time-update alert. Moving it to another studio date clears the earlier acceptance and requires a new response for a future date. Dates follow the studio’s time zone.',
    'Simultaneous Calendar connection checks share the same token refresh. If a connection is needed or expired, return to Google Calendar in Settings and reconnect. Use Disconnect to remove your own connection. A retry or event-change message does not undo your saved app response.',
    'Invitations added directly in Google Calendar still appear after the scheduled import. Respond to those in Google Calendar unless the event also has an app offer.',
  ], 'google calendar connect account consent rsvp accept decline invitation checkmark native sync disconnected'),
  article('remove-rental-person', 'How do I remove someone from a rental?', 'Manage the studio', 'Correct the staff on an upcoming, live, or completed rental, including someone who accepted in the app or was confirmed by Smooth.', [
    'In Schedule, open the appointment. Under Assigned people, choose Remove person (or Remove for a Calendar-only invitation) and review the confirmation. The remove-person icon on the schedule card also works.',
    'Choose Remove person. The app cancels that person’s current offers and removes them from the active team. Previous responses keeps a collapsed record of earlier responses.',
    'The Calendar removal is queued separately, including invitations added directly in Google Calendar. Its status shows whether it finished, needs a Google connection, or needs review. If the event has unrelated guests or the time changed, review the event directly in Google Calendar.',
    'Rental earnings reflect the corrected staffing after the next sync. A new assignment or a fresh Calendar invitation can add the person again.',
  ], 'remove person teammate cancel cancelled declined rental staff delete guest invitation live ongoing started in progress past ended completed confirmed worked', 'owner'),
  article('button-feedback', 'How do buttons and close controls work on my phone?', 'Account & notifications', 'Forms stay closed until you choose a field, and important actions show visible feedback.', [
    'Secondary actions use compact gray buttons across tabs. The main save or confirm action stays red; navigation icons keep their established appearance.',
    'Opening a dialog focuses its heading. Rental, assignment, availability, and payment dialogs appear as sheets near the bottom on phones. Tap a picker to open its choices, choose a row, or use the arrow keys and Enter on a keyboard.',
    'Presses respond immediately, menus open quickly from their control, and exits are shorter. While dragging a tab or sheet, it follows your finger directly; releasing completes or cancels the gesture. Touching or scrolling over a card or button does not leave a hover highlight. A deliberate tap still opens it, and keyboard navigation keeps its focus outline.',
    'Use the larger X to close a dialog; it remains reachable while you scroll. Cancel appears before the main action. A change shows Saving… followed by Saved when confirmed. A failed save keeps the form open with an explanation and Try again; if a change was saved but the view failed to reload, reload the view before another change.',
    'On a phone, pull down from the sheet’s top handle to close it. A short pull returns it to position. Scroll inside the content to read long details without moving the sheet. Your device’s Reduce Motion preference removes the spring animation.',
    'Important action buttons give a short vibration when the browser supports it. Saving an assignment or availability change also signals success or a problem. Unsupported browsers, including Safari on iPhone, keep the visual feedback without vibration. Reduced motion disables vibration.',
  ], 'button haptic vibration iphone close exit x dropdown picker feedback'),
  article('assign-rental', 'How do I assign a studio rental?', 'Manage the studio', 'Create an offer in Team Schedule or add the employee as a Google Calendar rental guest.', [
    'Suggested people prioritize preferred hours and exclude conflicts, existing invitations, and seasonal team members. Seasonal team members remain available in the manual employee picker when you deliberately need them. Open Suggested people below the employee picker, choose a suggestion, then select Send offer. Suggestions stay within studio hours, noon–10 PM Eastern. Outside those hours, choose someone manually for an exception. Unblocked people with no conflicting work are assumed available; sending an offer still requires their acceptance.',
    'Open Team Schedule and select the rental, or choose Schedule Work and select its Calendar appointment.',
    'On phones, the assignment card sits above the bottom edge. Scroll within the form for more fields; drag the top handle down or tap Close to dismiss it.',
    'When the selected employee requested this rental, choose Approve & confirm to put it on their schedule. For a new offer, choose an employee, review the time, add any instructions, and select Send offer.',
    'Background schedule checks wait while the form or a picker is open. Your choices and instructions stay in place if saving fails. Closing the form discards that draft; the next new offer starts fresh.',
    'The employee sees the offer in Alerts and the dashboard, with a push alert if enabled. New offers attached to Calendar events also queue a native Google invitation after Smooth connects Google Calendar.',
    'Add person opens the form with its choices closed. Tap Rental or assignment or Employee when you want to change a choice. The employee picker includes availability details, and you can tap anywhere on a confirmation row to check it.',
    'Changing a rental time on the same studio day keeps the current response. Moving to another studio date clears the previous acceptance and requires review or a new offer.',
    'For a rental that has started or ended, open its appointment and choose Assign person or Add person. Select the employee, check the confirmation that they are working or worked the displayed time, then choose Record person. Review and allow any listed conflict separately. This records Confirmed by Smooth, not an employee response or a payment. An expired pending offer is confirmed in place; previous declined or cancelled responses stay in the history.',
    'Owner-confirmed work counts toward rental hours and earnings under the existing payment rules on the next sync. It does not send a past Google invitation or change a Google RSVP.',
    'Each person appears once in appointment details. Check for Accepted in app; expand Calendar sync only when you need its delivery status. If the employee connected their Google account, their app response also updates the native Google RSVP. Google Calendar accepted appears only after verification; connection, retry, and review messages explain any delay. Description notes still update during the scheduled import.',
  ], 'assign rental booking appointment employee person studio calendar send offer invitation', 'owner'),
  article('override-conflict', 'How do I override a scheduling conflict or reassign work?', 'Manage the studio', 'Smooth can approve a recorded overlap, but the employee still needs to accept the offer.', [
    'When creating the offer, review the listed conflicts and enable the conflict override before saving.',
    'For an existing offer, use Allow time conflict after reviewing the overlap. The employee’s open appointment details update automatically. Time conflict approved by Smooth is separate from Accepted in app: approval allows a pending response, while an accepted response is already saved. Approving an overlap between two existing offers covers that same overlap from either offer. Each offer still needs its own response; unrelated conflicts and later time changes are not covered.',
    'Changing the assignment time clears the earlier conflict approval. Review the new time again.',
    'Choose Cancel offer to show its confirmation inside the current booking. Confirm with Cancel offer; the button shows Cancelling while saving, then the offer moves to Previous offers. A separate Google invitation remains until you use Remove person.',
    'To reassign a booking completely, open its details, choose Remove person beside the current teammate, confirm Remove person, then use Add person. Review the Calendar removal status before sending a replacement invite.',
  ], 'override conflict overlap overlapping double booked reassign change employee cancel offer', 'owner'),
  article('creative-submit', 'How do I accept and submit creative work?', 'Creative work', 'Creative Work holds deliverables such as edits, photo selections, designs, and posts.', [
    'Open Creative Work, select the assignment, and check the deadline and agreed pay, plus any brief or reference links.',
    'Choose Accept assignment to start, or Decline offer if you cannot take it. Your acceptance, submission, and pay are separate from other people assigned to the same work. If Smooth edits accepted terms, review and accept the updated offer.',
    'When it is ready, choose Submit work. Add shareable links if there are files to review. For physical work or work that does not need a link, leave Submission links blank. Submission notes are optional. Choose Send for review.',
    'If changes are requested, read the feedback and submit a revised version. Pay becomes earned after Smooth approves the submission.',
  ], 'creative task project edit deliverable submit upload files links video photos design accept deadline feedback revision', 'employee'),
  article('creative-manage', 'How do I assign, review, and pay creative work?', 'Creative work', 'Add past or upcoming creative work with a deadline and fixed agreed pay. A brief is optional.', [
    'Open Creative Work → Assign work. Assign to starts blank; select one or more people, add the title, set the deadline and Pay per person, and save. Review the total before assigning. Leave Brief & deliverables blank when instructions are not needed.',
    'Use a past deadline to add older work, or choose a deadline up to two years ahead. Open an active assignment and choose Edit work to change its title, brief, deadline, pay, or reference links. Changes apply to the selected person and require acceptance again if they already accepted. Approved work cannot be edited.',
    'Shared work appears in one card. Select a person inside to review their progress and pay. Choose Add people to offer the work to more teammates; existing assignments stay unchanged.',
    'To reuse work, open an assignment and choose Actions → Duplicate assignment. Review its title, brief, reference links, pay, and assigned people, set a new deadline, then select Create new offer. The original stays unchanged; confirmations, submissions, and payments are not copied.',
    'For work already completed, open the assignment, choose the person, then Actions → Confirm past work. Choose its completion date, confirm that they completed the work, and select Confirm & add earnings. It is labeled Confirmed by Smooth and counted on the completion date. This does not record a payment. Already approved, declined, and cancelled assignments cannot be confirmed again.',
    'Open submitted work to review any links or notes. Physical work and other tasks can be submitted without a link; verify the completed work, then choose Request changes or Approve work.',
    'Approved work appears in earnings and Payouts. A remaining advance covers eligible earnings first.',
    'After sending any remaining payment yourself, choose Record payout and enter the amount. Saving sends the person a You just got paid 💸 alert that opens Earnings. This records payment; it does not transfer money.',
  ], 'creative create assign brief optional notes no note empty blank deadline past date backdate older historical work flat fee approve submitted review revisions payment payout', 'owner'),
  article('manual-pay', 'How do I add pay for onboarding, training, or other work?', 'Earnings & advances', 'Add completed work directly from Payouts, with its payment status.', [
    'Expand Other work & payments, open a row, and choose Edit pay. Change its description, date, amount, or notes. Payments and advance credit are preserved; amounts cannot fall below them. Use person, Paid/Owed, and search filters in Payouts.',
    'Open Payouts → Add pay. Open the Team member and Work type pickers, then select a row. Both start blank. Under Payment status, choose Still owed or Already paid; Save pay stays visible while you scroll.',
    'Use Add option beside Work type to enter a custom name and choose Save option. It is selected immediately and saved across devices for future entries. Adding an option alone does not create pay.',
    'Enter the work date and amount. For Other work, add a short description. Add optional notes under More options.',
    'Choose Still owed to add earned pay to the person’s balance. An existing advance applies only to the person it belongs to.',
    'Choose Already paid only for money you already sent. Enter the payment date and optionally its method. This records payment; it does not transfer money.',
    'Choose Save pay. The entry updates Pay by team member and the employee’s Earnings, and its alert opens the pay details. Past work is counted by its work date.',
    'To record a later payment, open the entry under Other work & payments and choose Record payout. Saving a payout or an Already paid entry sends the person a You just got paid 💸 alert. Adding Still owed pay or editing an entry does not send a paid alert.',
  ], 'manual add pay payment onboarding training orientation other work completed past cash already paid owed amount custom options category dropdown work type', 'owner'),
  article('earnings', 'How do I read my earnings and pay owed?', 'Earnings & advances', 'Earned pay, upcoming estimates, and payments are different stages.', [
    'Period totals use studio time, including daylight-saving changes. Training and other manual pay are counted on the work date; creative work is counted on its approval date.',
    'On Home, the compact Earnings card displays pay owed or advance remaining. Tap anywhere on the card to open the full Earnings page.',
    'Use the Earnings page to see the summary, monthly chart, and appointment details. Choose a year to look at earlier earnings.',
    'A Paycheck processed alert shows the expected arrival date supplied by Smooth. Tap it to open Earnings. The ETA message alone does not change your paid or owed balance.',
    'A receipt marked Pending deposit updates your balance while you wait for the money to arrive. The expected date is an estimate. Smooth confirms the deposit before releasing the You just got paid 💸 alert. Tap it to open Earnings. Alerts and push notifications omit amounts and private notes.',
    'Appointment pay becomes earned once the appointment is complete and the customer is fully paid. A future assignment is an estimate until then.',
    'Below Payment history, expand Rental deductions to check rental charges, team discounts and payments already credited. Open the separate Other work & payments card for onboarding, training, and other pay added by Smooth. Tap a row for details by work date.',
    'Approved creative work is included in earnings. Unapproved creative work stays projected.',
    'Pay owed is the current account balance after recorded payments, advances, and eligible studio rental deductions. Period charts still show the earnings for that work. If something looks wrong, give Smooth the appointment or assignment name and date.',
  ], 'money earned earnings paycheck payroll payment paid owed income estimate pending commission rate', 'employee'),
  article('advance-balance', 'How does an advance affect my pay?', 'Earnings & advances', 'An advance is money already provided that covers eligible earnings as you earn them.', [
    'While an advance remains, the main pay card shows Advance remaining.',
    'Unpaid earned appointments and approved creative work reduce that balance. Work already marked paid stays unchanged.',
    'Appointment and creative-work details show the amount covered by the advance. Repeated syncs do not deduct it again.',
    'Once the balance reaches zero, the display returns to pay owed. If an earning is larger than the advance left, the extra amount becomes owed.',
  ], 'advance loan credit balance remaining clears prepaid already paid salary deduction earnings money'),
  article('home-layout', 'How do I change the order of my Home sections?', 'Manage the studio', 'The default order puts today’s work and decisions first. Save your own order for the six Home sections.', [
    'Open Home and use the sliders button in the header, labeled Edit Home layout.',
    'Drag a section by its handle, or use its move buttons to place it higher or lower in the list. You can reorder Today’s action list, Needs your decision, Financial summary, Team hours, Creative work, and Financial reports.',
    'Choose Save layout to apply the order to your account across devices. Cancel keeps the saved layout.',
    'Reset to default puts Today’s action list and Needs your decision first again; save the layout to keep that reset.',
    'If another device changed the saved layout, reload the saved order and review your changes before saving again. A failed save keeps your draft available.',
  ], 'home dashboard overview layout rearrange reorder move sections cards drag order customize coming up first top', 'owner'),
  article('owner-finances', 'What do This week and This month measure?', 'Earnings & advances', 'Expand Financial summary or Financial reports on Home to see completed revenue and team pay. These sections start collapsed.', [
    'Revenue includes completed, fully paid appointments and their tips, grouped by the appointment date.',
    'Team pay includes the earnings for those appointments, creative work approved during the period, and manual pay dated for work in the period. Pay remains a cost whether already paid, covered by an advance, or still owed.',
    'After team pay subtracts that team cost from revenue. Fees and other studio expenses are not deducted.',
    'Use Payouts for outstanding balances and payment history. Upcoming bookings and customer deposits are not completed revenue.',
  ], 'revenue money income made week month net profit subtraction team cost expenses payroll home overview total', 'owner'),
  article('team-hours', 'Where do I see each person’s hours by week?', 'Manage the studio', 'Home shows Team hours for every employee, with controls for earlier weeks.', [
    'Open Home and find Team hours. Use Previous week and Next week to browse completed weeks, or This week to return to the current totals. Each row keeps the person’s name and hours inside the card. The date range uses the studio’s Monday–Sunday week.',
    'Hours include accepted appointments and custom tasks that have ended. Pending, declined, cancelled, future, and still-running work does not add hours.',
    'The totals use Calendar booking start/end times and scheduled custom tasks from the live dashboard schedule, not clock-in records. Overlapping assignments and duplicate invitations count once. Hours do not depend on the customer’s payment status. Older weeks depend on the available imported schedule history.',
  ], 'team hours worked weekly per person employee work duration timesheet monday sunday', 'owner'),
  article('team-payouts', 'How much do I owe each team member?', 'Earnings & advances', 'Payouts starts with Pay by team member.', [
    'Find each person’s Amount owed, Total earned, and Paid totals together. Amount owed already subtracts the remaining payroll rental deductions from their unpaid earnings. Choose Rental deduction below the totals to expand Unpaid earnings and the Studio rental deduction. Choose it again to collapse the breakdown. When only a rental balance remains, choose Rental balance to see the amount carried forward. Any rental balance beyond their earnings carries forward; the amount to pay stays at zero.',
    'Choose Review missing rates to see the bookings that need a rate for this person. Select the booking, enter its hourly rate or percentage, review the calculated pay, and save. The next studio sync applies the correction to that booking.',
    'The totals cover all recorded completed, fully paid appointments and approved creative work. Future work and unapproved submissions are not earned yet.',
    'Advance credits reduce only that person’s Amount owed without counting twice as earnings or reducing anyone else’s pay. Paid excludes the advance credit shown separately. The separate advance balance shows how much remains to be worked off.',
    'Use Record payment beside a person’s totals on a wide screen, or beside their name on a phone, to review all earned pay through a valid date. The live balance includes studio rental deductions and every saved receipt.',
    'Use Add pay to record onboarding, training, or other completed work. Choose Still owed or Already paid. Expand Other work & payments to search entries by person or payment status. Choose Show more for older entries. Record payment covers unpaid added pay together with appointments and approved creative work after sending the payment.',
  ], 'payouts pay each person earned made total outstanding owe money advance balance', 'owner'),
  article('rental-details', 'Where can I read the client’s booking questions and rental details?', 'Schedule & availability', 'Open the appointment to see the information the client supplied at booking.', [
    'Appointments shows a table when there is room and wraps each booking into a card on narrower screens. Names, payment information, and assigned people fit without sideways scrolling. Choose Open appointment for its full details.',
    'On a phone, appointment details open as a sheet with a booking-type label and separate booking and assigned-people sections. Scroll inside the sheet and use Close when finished.',
    'Choose Open appointment from Schedule or All appointments, choose View rental details on Home, or tap its alert. Each opens the same appointment panel with the current details, people, acceptance responses, and relevant actions. Balance due shows the amount left to pay. A fully paid appointment shows $0.00 due and a separate Paid in full status. Confirm with Smooth appears only when an employee’s payment information needs review. Only Smooth can choose Review payment. Team rentals handled in payroll show zero due at the studio.',
    'Studio A Rental, Studio B Rental, and Studio Rental bookings include the calendar, client name, phone, email, listed price, paid-online amount, rental form name, and setup answers such as shoot type, backdrop, and props. Blank form answers say Not provided. If setup information is missing from the synced booking, Home asks you to confirm the backdrop and equipment with Smooth rather than guessing. Preparation instructions added by Smooth remain separate.',
    'For a Photoshoot Package, check the scheduled start and end times at the top of the appointment. Under Booking details, read the client’s intake questions and answers from Calendar. An unanswered question says Not provided.',
    'Details update after the next Calendar import. Smooth and the employees assigned to the booking can see them. The price and paid-online amount here are the values recorded in the booking description; the payment summary tracks the latest reconciled payment status.',
  ], 'rental appointment description booking client setup backdrop lights equipment photoshoot notes'),
  article('record-payout', 'How do I record a team payment?', 'Earnings & advances', 'Record one reviewed payment after sending the money.', [
    'The payment review sheet stays at a steady height while checking the current balance. Recording remains disabled until the current preview is ready and you confirm the payment.',
    'Open Payouts and choose Record payment on the person’s row. Select Use period end or choose Work completed through in studio time.',
    'Review earned appointments, training, onboarding, and approved creative work together. Expand the earnings and studio rental lines to inspect what is included.',
    'Expand Studio rentals deducted to check the rental price, team discount and any previous payments. Payment to record subtracts only the remaining balance for eligible completed rentals. Earlier receipts stay intact.',
    'Enter the payment method and optional note. Tap the confirmation row after checking the exact amount was already sent, then use the payment button at the bottom. It stays visible while the details scroll. If deductions cover all earnings, choose Apply rental deductions instead.',
    'The saved receipt shows the amount recorded, rental deduction, remaining pay, and any rental balance carried forward. Payment history keeps the receipt. The app records payment; it does not transfer money.',
    'Check the alert timing before saving. Paid alert on hold saves the receipt and updates Earnings without sending an alert. Other cash payments alert the employee immediately. Deductions alone never send a paid alert.',
    'For a held payment, verify that Gusto paid the person. On or after the expected deposit date, open Payouts → Payment alerts on hold. Choose Confirm Gusto paid for that person, then Yes, send paid alert. A late deposit stays on hold until you confirm. Do not record another payment.',
    'If the connection fails, Retry this payment checks the same receipt without adding a second payment or alert. A changed balance requires Review updated balance and a new confirmation.',
  ], 'mark paid employee payroll payout paid through individual employee cash apple pay record payment receipt retry gusto deposit hold release paid alert', 'owner'),
  article('team-rentals', 'How does my own studio rental affect my pay?', 'Earnings & advances', 'Completed team rentals reduce the renter’s overall payment account.', [
    'The renter is matched using a registered email or a unique exact team name on the booking. Being assigned as staff does not make someone the renter.',
    'Open Rental deductions in Payouts or Earnings to see each rental’s name, date, and deduction. The section starts collapsed.',
    'For rentals starting Dec 20, 2026 or later, the dashboard subtracts the team discount and any amount already paid from the price once per rental. You never owe less than zero. If Acuity requests payment, check with Smooth before paying.',
    'Earlier eligible rentals keep their original price. Rentals before September 25, 2026 or your saved team start date are excluded. Any rental balance beyond your earnings carries forward.',
    'A team rental is self-served and does not earn an assistant commission for the renter. A rental changed after a deduction is flagged for Smooth to review.',
  ], 'rent studio own booking personal rental charge deduction account net pay negative carry forward'),
  article('unapproved-appointments', 'What happens if nobody accepts an appointment?', 'Schedule & availability', 'An appointment is considered cancelled once its end time passes without any team acceptance.', [
    'Accepted Calendar invitations and accepted dashboard offers count as approval. Pending, tentative, or declined responses do not.',
    'The dashboard labels the appointment Cancelled and excludes it from earned pay and completed appointment revenue. The Calendar record is retained.',
    'A recognized team member’s own studio rental is self-served and stays available for the rental deduction.',
  ], 'cancellation cancelled no approval nobody accepted appointment end passed'),
  article('advance-review', 'How do I review a changed advance earning?', 'Manage the studio', 'Payouts identifies the person whose saved advance credit needs review.', [
    'Open Payouts and tap Review beside Advance review. This appears only when a saved credit no longer matches an eligible earning.',
    'Review the person, rental or task, reason, Advance credit kept, Current earning, and any Prior cash recorded. The amounts describe the current record and saved credit; they are not a full before-and-after edit history.',
    'Choose Open rental or Open task to view a record that is still available. If it was removed, expand Record reference to identify it in your records. Older removed records may not retain a title or date.',
    'For rentals, How to correct this shows completion, customer payment, and person/pay-rate checks from your saved rental details. Use Open rental to review dates or assigned crew.',
    'If a completed rental is not marked fully paid and you received the customer’s balance, choose Update customer payment. That rental is selected for the existing review and confirmation process. Leave it unpaid if you have not received the balance.',
    'After correcting the source, choose Sync Calendar. Reopen Advance review and choose Check again after the sync finishes. The discrepancy clears when the saved credit matches an eligible earning again.',
    'Reviewing or closing this panel does not change pay, release advance credit, or mark a discrepancy resolved. An intentional pay change still needs a separate accounting decision.',
  ], 'advance review warning changed credited credit earning mismatch missing removed lower rental task person akiva preserved pay', 'owner'),
  article('appointment-pay', 'How do I audit pay by appointment?', 'Manage the studio', 'Open Appointments to compare the client price with each assigned person’s pay.', [
    'Choose a team member or search for a client, service or name. Dates & filters lets you select a category, client payment status and inclusive work dates based on when appointments end in Tallahassee.',
    'The four totals cover every matching appointment, including rows below Show more. Choosing one person limits the pay totals to their assignments. For shared work, each person has their own rate and amount.',
    'Open the covered amount to see recorded receipts and advances. Covered can include rental offsets or a deposit awaiting confirmation. Check Payouts for other work, personal rentals and the final amount to pay.',
    'Choose Add-ons & fees to find titles that mention an extra item or fee. Check these when a percentage applies to the full price.',
    'Review payment opens the client balance. Check Acuity for cash and other payments before confirming it. For a personal rental, verify any flagged overlap between an online payment and a paycheck deduction. A certificate may have been used.',
    'Still owed includes completed work with confirmed client payment. Awaiting client and upcoming estimates stay separate. Use Review pay to check partial credits, rate or price gaps and differences between payment records.',
  ], 'audit assigned person rate commission per appointment paid owed receipt booked split partial payroll dates totals', 'owner'),
  article('review-customer-payment', 'How do I review a customer deposit or missing balance?', 'Manage the studio', 'Use the payment review controls to reconcile what was actually received.', [
    'In Appointments, choose Review payment on the booking and compare Price, Recorded online, and Remaining. Check Acuity for cash or another method if the online amount only covers a deposit.',
    'A partial payment on a future appointment is a deposit. A completed appointment with an unconfirmed remainder needs review.',
    'If you have confirmed the remainder through an invoice, cash, or another payment method, record the appropriate paid decision. Choose Not fully paid if a balance is still due.',
    'If the recorded payment is above the price, the extra is treated as a tip. Clear a manual status when you want the imported payment data to decide again.',
  ], 'customer price deposit pending review overdue unpaid remainder invoice acuity cash apple pay tip manual override', 'owner'),
  article('match-stripe', 'How do I match an unmatched Stripe payment?', 'Manage the studio', 'Match only when the charge and appointment belong together.', [
    'Open a payment in the Stripe matching area and choose the correct Calendar appointment.',
    'Compare the customer, payment date, amount, appointment date, and appointment price before saving.',
    'Choose Save payment match. A deposit, final payment, and tip can each be linked to the same appointment.',
    'Payment dates can differ from appointment dates. If you cannot identify the correct appointment, leave the payment unmatched until you can verify it.',
  ], 'stripe match unmatched charge payment receipt received invoice transaction deposit tip verification reconcile', 'owner'),
  article('sync-data', 'How do I refresh Calendar, payments, and assignment notes?', 'Manage the studio', 'The server checks every five minutes and starts an import when data is due. An import still needs time to finish.', [
    'Server imports continue when the app is closed. A server trigger starts due imports without waiting for delayed GitHub scheduled starts. If an import stays queued for 15 minutes without starting, the timer can request another one. While signed in, the visible dashboard quietly checks for saved data every 30 seconds and when you return or reconnect. This reads saved information without starting another import or rewriting rentals and earnings.',
    'Open Settings → Data sync.',
    'Choose Sync now, review the action, and start it.',
    'Wait for the import and save to finish. Routine syncs no longer need a website deployment. The dashboard reads saved data automatically; if a sync fails, use View details to review the result before retrying. Reload an already-open older app version once to use the updated refresh.',
    'App assignment responses save immediately. Imported Calendar data, payments, payroll snapshots, and Calendar description notes update through sync. Older full Calendar imports are rejected when a newer read is already saved; retry with a fresh sync.',
    'Each automatic check saves only new, changed, or removed rentals and earnings. Unchanged history stays available for previous weeks, and an incomplete import keeps the last complete schedule and payroll.',
  ], 'sync refresh reload data calendar google stripe five 5 minutes workflow github stale not updated failure', 'owner'),
  article('studio-info', 'Where are the studio contacts, access codes, and Wi-Fi?', 'Studio resources', 'Studio Info keeps those details together for signed-in team members.', [
    'Open Settings → Studio info.',
    'Search for the item or filter by Contacts, Access, or Wi-Fi.',
    'Open a contact to expand its details. Use Show to reveal a hidden code and Copy where available.',
    'Keep access details within the authorized team.',
  ], 'contact phone number tay access code door lock password wifi wi fi internet key studio information'),
  article('rental-checklist', 'How do I use the rental checklist?', 'Studio resources', 'Each appointment has a shared checklist; Resources also keeps the general reusable guide.', [
    'Use Resources → Rental Checklist. Appointment details no longer include checklist controls.',
    'If another person changes a step at the same time, choose Try again to load current progress before retrying your change. A failed save does not mark the step completed.',
    'Open Rental Checklist under Resources in the sidebar.',
    'Use Resources → Rental Checklist. Appointment details no longer include checklist controls.',
    'Work through the sections and check each completed step. Record a BTS video while the session is happening.',
    'Post the BTS video to Content Vault after the rental, then ask for the trigger back before the client leaves.',
    'Keep the rest of the studio reset and equipment checks. Use the checklist for the correct booking when it is linked to a rental.',
  ], 'rental checklist bts behind the scenes content vault post upload trigger back flash trigger closing return equipment prep clean walkthrough backdrop lights strobe reset steps setup'),
  article('rental-balance-alert', 'When do I get an unpaid rental reminder?', 'Account & notifications',
    'Current assigned staff receive a one-time reminder near the final 10 minutes of a studio rental when recent recorded payments confirm that a balance remains.', [
    'Team rentals handled in payroll skip this reminder. The service checks upcoming rentals every five minutes. The notification usually arrives within the final 10 minutes of the booking.',
    'Only accepted rental staff receive it. People removed from the rental or who have not accepted do not receive a reminder.',
    'The reminder needs a recorded paid amount and recently synced Calendar/Stripe information. Fully paid rentals, unknown payment totals, and old sync data do not trigger a balance-due claim.',
    'Tap the reminder to open Schedule and review the rental. Confirm the amount owed with Smooth before the client leaves. The alert never charges a customer.',
    'Saved reminders remain in Alerts. To get phone pushes too, enable them in Settings → Notifications.',
  ], 'studio rental remaining unpaid balance deposit checkout ten minutes 10 minutes push notifications stripe acuity payment'),
  article('guidelines', 'How do I find a studio rule or ask an unanswered question?', 'Studio resources', 'Studio Guidelines contains the studio’s operating rules and answers.', [
    'Open Studio Guidelines under Resources.',
    'Type what you need in search, or choose a category and open a matching question.',
    'If the answer is missing, choose Ask a question and add it to the queue.',
    'Check back after Smooth answers and publishes it. Search Studio Guidelines for rental procedures, studio shifts, team availability, and payment responsibilities. Help explains the dashboard; Studio Guidelines explains how the studio operates.',
  ], 'guidelines rulebook rules policy policies search questions answer queue ask request studio guide'),
  article('edit-resources', 'How do I update studio information and checklist steps?', 'Studio resources', 'Smooth can edit the shared studio resources.', [
    'For contacts, access, and Wi-Fi, open Settings → Studio info. Choose Add info, or Edit on an existing item.',
    'Set its category, label, value, and optional note. Use the code/password type for details that should start hidden.',
    'For the rental checklist, open Resources → Rental Checklist → Edit checklist.',
    'Add, edit, or remove steps and organize them by section. Save your changes for the team.',
  ], 'edit add remove delete contact access wifi information checklist steps customize sections', 'owner'),
  article('edit-guidelines', 'How do I publish guidelines and answer queued questions?', 'Studio resources', 'Use the owner controls in Studio Guidelines to keep the rulebook current.', [
    'Open Studio Guidelines → Edit or import, then choose New guideline or select an existing entry.',
    'Use a clear question as its title, a short answer, a suitable category, and useful search tags.',
    'Open Questions to answer. Scroll the list or search, then choose a question. Save answer & next keeps your draft private on this device. Use existing studio policies to answer questions you can resolve. Leave questions open when a policy decision is still needed.',
    'Review the changes and publish them. Published answers leave the unanswered queue and become available to the team and Daily Quiz. Importing or editing a draft alone does not replace the team’s published guide.',
  ], 'guidelines rulebook publish edit import categories tags questions queue unanswered build together draft', 'owner'),
  article('vault-upload', 'How do I upload content for a booking?', 'Studio resources', 'Start from the rental or appointment to keep clips from the same visit together.', [
    'On Home or Schedule, expand Upload Content. Pick a date and tap the upload icon for any team booking. The upload button appears when the appointment starts and stays available afterward, even when someone else is assigned. This does not change pay or assignments.',
    'Sign in to Content Vault if asked. Check the client, category, date, start time and studio. Use Edit to correct the details or choose a different booking.',
    'Tap Choose Videos or Record. Keep the vault open until the uploads finish. Find clips under Clients or search by name and date.',
    'If a booking cannot be verified, check that you signed in with the same dashboard account. Pick the date, category and booking manually if needed.',
  ], 'upload content vault bts clip video rental appointment happening now record footage late shoot link'),
  article('external-apps', 'How do I open Productions or Content Vault?', 'Studio resources', 'These sidebar links open separate apps.', [
    'For a specific booking, open that appointment and tap Upload Content, or find it by date on Home.',
    'Open the Studio Dashboard switcher under the logo. Choose Production Dashboard for planning or Content Vault for files and deliverables.',
    'The external-link icon means you are leaving this dashboard. The destination may ask you to sign in separately.',
    'For a creative submission, copy a shareable file or folder link and add it to Submit work in Creative Work.',
  ], 'productions production external links content vault upload files folder sharing deliverable shot list'),
  article('temp-check', 'How do I use Temp Check?', 'Temp Check & SmoothStars', 'Temp Check is a quick mood check-in on Home.', [
    'Recent check-ins show Today or Yesterday beside their time. Older check-ins show the date. Labels follow the studio’s time zone.',
    'Choose Temp Check at the top of Home, above your next shift or rental, or use the check-in popup when it appears.',
    'Choose the emoji that fits how you feel, or skip the check-in.',
    'Temp Checks use a varied 60–100 minute interval. Their timing is shared across visits and devices, so reopening the app does not repeat the same popup. Answering or skipping starts a fresh interval. Temp Check and Daily Quiz controls appear on Home.',
  ], 'temp temperature check mood emoji happy sad tired chilling overwhelmed checkin feeling popup'),
  article('daily-quiz', 'How do Daily Quiz questions and points work?', 'Temp Check & SmoothStars', 'You can answer up to three questions a day, with time between them.', [
    'Choose Daily Quiz beside Temp Check at the top of Home when a question is ready.',
    'Choose your answer and submit it. Correct answers earn Easy: 5 points, Medium: 10, or Very Hard: 15.',
    'After answering, the next question unlocks two hours later. The remaining difficulty is chosen for you; the three daily questions are not offered at once.',
    'Questions use published studio guidelines in every daily round, with practical situations about assignments, rentals, equipment, cleanup, payments, safety, and closing. Topics rotate and recent repeats are deprioritized. Entries marked Answer later and private access details are excluded. Unanswered older trivia is replaced when you next open the quiz; completed answers, points, and the two-hour wait stay unchanged.',
  ], 'daily quiz creative question points answer correct wrong difficulty easy medium hard 5 10 15 two hours next tomorrow'),
  article('smoothstars', 'Where do I see my points and SmoothStars?', 'Temp Check & SmoothStars', 'Road to a SmoothStar lives in the sidebar.', [
    'Open the sidebar and look for Road to a SmoothStar.',
    'The card shows your points, collected stars, and progress toward the next one.',
    'Tap it to open My SmoothStars and see recent quiz answers. Each new goal takes 500 points; earlier stars and progress are preserved. The large X at the top and Done at the bottom stay visible while you scroll.',
    'Smooth can also adjust points or award and remove stars. Your current totals reflect those changes.',
  ], 'smoothstar smoothstars stars sticker reward points progress goal 500 score collection road badge'),
  article('manage-stars', 'How do I adjust points, stars, or today’s check-in?', 'Manage the studio', 'The team engagement controls let Smooth manage an employee’s current progress.', [
    'Check-in cards, Latest Temp Check, and Temp Checks history show Today or Yesterday for recent entries, then the date for older entries, with the time kept visible.',
    'Open the team check-ins and SmoothStars area, then select the employee.',
    'The person opens on Overview with their latest Temp Check, points, stars, and today’s quiz progress. Choose Manage to reveal the editing controls.',
    'Choose the points or star action and enter the amount where requested.',
    'To let someone retry, reset today’s Temp Check or the selected question. Resetting a question removes points from that answer before a new attempt.',
    'Review the result. Use History and expand Temp Checks, Points & SmoothStars, Quiz answers, or Resets to review activity. Close with the large X at the top or Done at the bottom; both stay visible while you scroll. Points and star adjustment history is visible only to Smooth.',
  ], 'admin add remove reset points stars smoothstars mood temp check question daily quiz retry reward', 'owner'),
  article('team-accounts', 'How do I set up a new employee’s dashboard access?', 'Manage the studio', 'Use Team to manage the people who work with the studio.', [
    'Open Team → People and find the employee’s compact card. It shows earned pay, Still owed or Advance left, the appointment count, and the next accepted date.',
    'For an account awaiting setup, choose Set up private account. Enter their email addresses, separated by commas, and choose their pay setup.',
    'Use one account per person, with up to 10 addresses. The first is the default for invitations; a connected Google address takes priority. Calendar assignments to any saved address match that same account. An address cannot belong to two people.',
    'Choose Review accounts, check the email addresses and pay settings, then Activate accounts. Wait for activation to finish before sharing their private login.',
    'After activation, open Settings → Team logins → View team logins. Choose the employee, then Show password or Copy login details. Share their details privately. Closing the panel hides the password and clears the selection.',
    'Employees open the dashboard, select their name, and enter their individual password. Their Calendar email is not their dashboard login.',
    'Employees use their own account to accept work, update availability, view earnings, and configure their own device settings.',
  ], 'new hire employee account access password team add onboarding login missing', 'owner'),
  article('updates', 'Where do I see what changed in the dashboard?', 'Getting started', 'The version and update history are at the bottom of the dashboard.', [
    'On short pages the version footer sits just above the bottom navigation. On longer pages, scroll to the end of the content.',
    'Open What changed from the version footer. The heading and Close button stay visible while you scroll the controls and update history below them.',
    'Updates made on the same day share a box; each version still lists its own changes.',
    'Search or filter the history to find a feature. Employees see relevant feature and appearance notes; Smooth sees the complete history.',
    'Return to Settings → Help for instructions on using a changed feature.',
  ], 'version release updates notes changelog history what changed new features'),
];

const stop = new Set('a an and are as at be can could do does for from get have how i in is it me my of on or please the this to use we what where why with you your see much want need im ive find'.split(' '));
const equivalents = {
  faceid: ['face', 'id', 'passkey'], face: ['passkey'], login: ['sign', 'account'], signin: ['sign', 'account'],
  iphone: ['ios', 'safari'], alerts: ['notification'], alert: ['notification'], notify: ['notification'], notifications: ['notification'],
  money: ['pay', 'earnings'], paycheck: ['pay', 'earnings'], payroll: ['pay', 'earnings'], pay: ['earnings'],
  unavailable: ['block', 'time'], vacation: ['block', 'time'], classes: ['class'], school: ['class'],
  booked: ['rental'], booking: ['rental'], appointment: ['rental'], sticker: ['smoothstar'], star: ['smoothstar'], stars: ['smoothstar'],
  wifi: ['wi', 'fi'], password: ['sign', 'account'], upload: ['submit', 'files'], submitted: ['submit'],
};
const normalize = value => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const stem = word => word.length > 4 ? word.replace(/(?:ing|ies|s)$/, ending => ending === 'ies' ? 'y' : '') : word;
const words = value => normalize(value).split(' ').filter(word => word && !stop.has(word));
function closeWord(a, b) {
  if (a === b || (a.length >= 4 && b.startsWith(a))) return true;
  if (Math.min(a.length,b.length) < 5 || Math.abs(a.length-b.length) > 1) return false;
  let i=0,j=0,difference=0;
  while(i<a.length && j<b.length) {
    if(a[i]===b[j]) {i++;j++;continue;}
    if(++difference>1)return false;
    if(a.length>=b.length)i++;
    if(b.length>=a.length)j++;
  }
  return difference+(a.length-i)+(b.length-j)<=1;
}
export const helpForRole = isOwner => HELP_ARTICLES.filter(item => isOwner || item.role !== 'owner');
export function searchHelp(query, isOwner, category = 'all') {
  const available=helpForRole(isOwner).filter(item => category === 'all' || item.category === category);
  const terms=words(query);
  if(!terms.length)return available;
  return available.map(item => {
    const title=words(item.title).map(stem), tags=words(item.keywords).map(stem), content=words([item.summary,...item.steps].join(' ')).map(stem);
    let matched=0,score=0;
    for(const term of terms) {
      const choices=[term,...(equivalents[term]??[])].map(stem);
      const points=choices.some(q=>title.some(w=>closeWord(q,w))) ? 9 : choices.some(q=>tags.some(w=>closeWord(q,w))) ? 6 : choices.some(q=>content.some(w=>closeWord(q,w))) ? 2 : 0;
      if(points)matched++;score+=points;
    }
    if(normalize(item.title).includes(normalize(query)))score+=20;
    return {item,score:score*(matched/terms.length),matched};
  }).filter(result=>result.matched>0 && (terms.length<3 || result.matched>=Math.ceil(terms.length/2)))
    .sort((a,b)=>b.score-a.score || a.item.title.localeCompare(b.item.title)).map(result=>result.item);
}
