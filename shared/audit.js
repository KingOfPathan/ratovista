// Names for what the audit log records, used by the server and the pages.
export const ACTIONS = {
  'rates.publish': 'Rates published', 'rates.load': 'Older rates filled in', 'list.change': 'List changed',
  'design.publish': 'Design published', 'design.add': 'Design added', 'design.remove': 'Design deleted', 'palette.save': 'Colour set saved', 'palette.remove': 'Colour set deleted',
  'poster.add': 'Poster added', 'poster.remove': 'Poster deleted', 'logo.add': 'Logo uploaded', 'schedule.publish': 'Schedule published', 'settings.publish': 'Settings published',
  'brand.save': 'Brand applied', 'brand.reset': 'Brand removed',
  setup: 'Password set', login: 'Logged in', 'login.failed': 'Wrong password', 'login.password': 'Password changed', 'login.reset': 'Password removed', logout: 'Logged out',
  'tv.add': 'TV added', 'tv.remove': 'TV removed', 'tv.online': 'TV connected', 'tv.offline': 'TV disconnected', 'tv.show': 'TV confirmed', 'tv.update': 'TV app update', 'tv.updated': 'TV app updated',
  'log.start': 'Audit log started', 'app.start': 'App started', 'app.stop': 'App stopped', 'audit.export': 'Audit log exported', 'backup.download': 'Backup downloaded', 'backup.update': 'Backup before an update', 'backup.restore': 'Backup restored', 'backup.reset': 'Reset to the original', 'backup.undo': 'Restore or reset undone',
};
export const KINDS = { rates: 'Rates and lists', design: 'Designs and posters', schedule: 'Schedule', settings: 'Settings', login: 'Logins', tv: 'TVs', system: 'App, backup and exports' };
const START = { rates: ['rates.', 'list.'], design: ['design.', 'palette.', 'poster.', 'logo.'], schedule: ['schedule.'], settings: ['settings.', 'brand.'], login: ['login', 'logout', 'setup'], tv: ['tv.'], system: ['app.', 'log.', 'audit.', 'backup.'] };
export const actionsOf = kind => Object.keys(ACTIONS).filter(a => START[kind].some(s => a.startsWith(s)));
