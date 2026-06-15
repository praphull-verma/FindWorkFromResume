/**
 * Notification Engine.
 * Event-driven notifications with provider interface.
 * Phase 1: Dashboard + Browser notifications.
 * Phase 2 stubs: Discord, Slack, Telegram, Email.
 */

const db = require('./db');

// ─── Notification Types ──────────────────────────────────────────────────────

const NOTIFICATION_TYPES = {
  NEW_MATCH: 'NEW_MATCH',
  PERFECT_MATCH: 'PERFECT_MATCH',
  DREAM_COMPANY: 'DREAM_COMPANY',
  SALARY_ALERT: 'SALARY_ALERT',
  REMOTE_ALERT: 'REMOTE_ALERT',
  JOB_REMOVED: 'JOB_REMOVED',
  SCAN_COMPLETE: 'SCAN_COMPLETE',
  NEW_COMPANY: 'NEW_COMPANY'
};

// ─── Provider Interface ─────────────────────────────────────────────────────

class NotificationProvider {
  constructor(name) { this.name = name; this.enabled = false; }
  async send(notification) { throw new Error(`${this.name}: send() not implemented`); }
  configure(config) { /* override */ }
}

class DashboardNotificationProvider extends NotificationProvider {
  constructor() { super('dashboard'); this.enabled = true; }
  async send(notification) {
    return db.notifications.create(notification);
  }
}

class BrowserNotificationProvider extends NotificationProvider {
  constructor() { super('browser'); this.enabled = true; }
  async send(notification) {
    // Browser notifications are handled client-side via the API response.
    // We store them as dashboard notifications which the frontend polls.
    return null;
  }
}

// Phase 2 stubs
class DiscordNotificationProvider extends NotificationProvider {
  constructor() { super('discord'); this.enabled = false; }
  async send(notification) { /* Phase 2 */ return null; }
  configure(config) { this.webhookUrl = config.webhookUrl; }
}

class SlackNotificationProvider extends NotificationProvider {
  constructor() { super('slack'); this.enabled = false; }
  async send(notification) { /* Phase 2 */ return null; }
  configure(config) { this.webhookUrl = config.webhookUrl; }
}

class TelegramNotificationProvider extends NotificationProvider {
  constructor() { super('telegram'); this.enabled = false; }
  async send(notification) { /* Phase 2 */ return null; }
  configure(config) { this.botToken = config.botToken; this.chatId = config.chatId; }
}

class EmailNotificationProvider extends NotificationProvider {
  constructor() { super('email'); this.enabled = false; }
  async send(notification) { /* Phase 2 */ return null; }
  configure(config) { this.smtp = config.smtp; this.to = config.to; }
}

// ─── Notification Engine ─────────────────────────────────────────────────────

const providers = [
  new DashboardNotificationProvider(),
  new BrowserNotificationProvider(),
  new DiscordNotificationProvider(),
  new SlackNotificationProvider(),
  new TelegramNotificationProvider(),
  new EmailNotificationProvider()
];

/**
 * Send a notification through all enabled providers.
 */
async function notify(notification) {
  const results = [];
  for (const provider of providers) {
    if (provider.enabled) {
      try {
        const result = await provider.send(notification);
        results.push({ provider: provider.name, success: true, id: result });
      } catch (err) {
        results.push({ provider: provider.name, success: false, error: err.message });
      }
    }
  }
  return results;
}

/**
 * Notify about new job matches from a scan.
 */
async function notifyNewMatches(matches, profile) {
  const shouldNotify = db.settings.get('notifyOnNewMatch') !== 'false';
  if (!shouldNotify) return;

  for (const match of matches.slice(0, 10)) { // Max 10 notifications per scan
    if (match.score >= 80) {
      await notify({
        type: NOTIFICATION_TYPES.PERFECT_MATCH,
        title: `Perfect match at ${match.company}`,
        body: `${match.title} — ${match.score}% match score`,
        jobId: match.id,
        companyId: match.companyId,
        score: match.score
      });
    } else if (match.score >= 60) {
      await notify({
        type: NOTIFICATION_TYPES.NEW_MATCH,
        title: `New match: ${match.title}`,
        body: `${match.company} — ${match.score}% match`,
        jobId: match.id,
        companyId: match.companyId,
        score: match.score
      });
    }
  }
}

/**
 * Notify about dream company postings.
 */
async function notifyDreamCompany(company, newJobs) {
  const shouldNotify = db.settings.get('notifyOnDreamCompany') !== 'false';
  if (!shouldNotify || newJobs.length === 0) return;

  await notify({
    type: NOTIFICATION_TYPES.DREAM_COMPANY,
    title: `${company.companyName} posted ${newJobs.length} new job${newJobs.length > 1 ? 's' : ''}`,
    body: newJobs.slice(0, 3).map(j => j.title).join(', '),
    companyId: company.id
  });
}

/**
 * Get notifications for the dashboard.
 */
function getNotifications(options = {}) {
  return db.notifications.list(options);
}

/**
 * Mark a notification as read.
 */
function markRead(id) {
  db.notifications.markRead(id);
}

/**
 * Mark all notifications as read.
 */
function markAllRead() {
  db.notifications.markAllRead();
}

/**
 * Get unread notification count.
 */
function getUnreadCount() {
  return db.notifications.unreadCount();
}

/**
 * Get available notification providers and their status.
 */
function getProviders() {
  return providers.map(p => ({
    name: p.name,
    enabled: p.enabled,
    comingSoon: !p.enabled && p.name !== 'browser'
  }));
}

module.exports = {
  notify,
  notifyNewMatches,
  notifyDreamCompany,
  getNotifications,
  markRead,
  markAllRead,
  getUnreadCount,
  getProviders,
  NOTIFICATION_TYPES
};
