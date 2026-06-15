/**
 * Intelligence Analytics Engine.
 * Computes dashboard metrics, trends, and insights.
 */

const db = require('./db');

/**
 * Get the full analytics dashboard data.
 */
function getDashboardAnalytics() {
  return {
    summary: db.analytics.summary(),
    companiesByAts: db.analytics.companiesByAts(),
    topHiringCompanies: db.analytics.topHiringCompanies(15),
    jobsOverTime: db.analytics.jobsOverTime(30),
    eventsByDay: db.analytics.eventsByDay(14),
    scanHealth: db.analytics.scanHealth(),
    recentScans: db.scans.list({ limit: 10 }),
    industryBreakdown: getIndustryBreakdown(),
    atsDistribution: getAtsDistribution(),
    jobsByType: getJobsByType()
  };
}

/**
 * Get summary stats for the top bar.
 */
function getQuickStats() {
  const summary = db.analytics.summary();
  return {
    companiesMonitored: summary.totalCompanies,
    activeCompanies: summary.activeCompanies,
    jobsDiscovered: summary.totalJobs,
    activeJobs: summary.activeJobs,
    totalEvents: summary.totalEvents,
    unreadNotifications: summary.unreadNotifications,
    watchlists: summary.totalWatchlists
  };
}

/**
 * Get company industry breakdown.
 */
function getIndustryBreakdown() {
  const companies = db.companies.list({ limit: 10000 });
  const breakdown = {};

  for (const company of companies) {
    const industry = company.industry || 'Other';
    if (!breakdown[industry]) {
      breakdown[industry] = { count: 0, activeJobs: 0 };
    }
    breakdown[industry].count++;
    breakdown[industry].activeJobs += company.jobCount || 0;
  }

  return Object.entries(breakdown)
    .map(([industry, data]) => ({ industry, ...data }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Get ATS provider distribution.
 */
function getAtsDistribution() {
  const atsCounts = db.analytics.companiesByAts();
  const total = atsCounts.reduce((sum, a) => sum + a.count, 0);

  return atsCounts.map(a => ({
    ...a,
    percentage: total > 0 ? Math.round((a.count / total) * 100) : 0
  }));
}

/**
 * Get jobs breakdown by employment type.
 */
function getJobsByType() {
  const jobs = db.jobs.list({ active: true, limit: 10000 });
  const types = {};

  for (const job of jobs) {
    const type = job.employmentType || 'unknown';
    types[type] = (types[type] || 0) + 1;
  }

  return Object.entries(types)
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Get hiring velocity: new jobs discovered per day over the last N days.
 */
function getHiringVelocity(days = 7) {
  const jobsOverTime = db.analytics.jobsOverTime(days);
  const total = jobsOverTime.reduce((sum, d) => sum + d.count, 0);
  return {
    dailyAverage: days > 0 ? Math.round(total / days) : 0,
    totalNew: total,
    trend: jobsOverTime
  };
}

module.exports = {
  getDashboardAnalytics,
  getQuickStats,
  getIndustryBreakdown,
  getAtsDistribution,
  getJobsByType,
  getHiringVelocity
};
