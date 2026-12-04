/** Loads every model once so mongoose knows about all of them. */
module.exports = {
  User: require('./User'),
  StudentProfile: require('./StudentProfile'),
  EmployerProfile: require('./EmployerProfile'),
  Job: require('./Job'),
  Shift: require('./Shift'),
  AcademicSchedule: require('./AcademicSchedule'),
  Availability: require('./Availability'),
  Resume: require('./Resume'),
  Application: require('./Application'),
  Recommendation: require('./Recommendation'),
  Notification: require('./Notification'),
  SavedJob: require('./SavedJob'),
  ContactMessage: require('./ContactMessage'),
};
