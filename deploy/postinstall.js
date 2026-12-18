'use strict';

// Only deploy when this package is installed globally on the target host.
// A regular local npm install in the source checkout will not publish the site.
if (process.env.npm_config_global === 'true') {
  require('./deploy.js');
} else {
  console.log(
    'IoTAWorx website package installed locally; automatic deployment is skipped. ' +
    'Install the package globally on the target host to deploy.'
  );
}
