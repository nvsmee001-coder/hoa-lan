'use strict';
// PM2 reads the private root .env; never put credentials in this tracked file.
module.exports = {apps: require('./scripts/production-config').productionConfig().apps};
