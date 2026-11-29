// R8 elimina el constructor de WorkDatabase_Impl (WorkManager) y la app se cierra al abrir.
const { withGradleProperties } = require('expo/config-plugins');

module.exports = (config) =>
  withGradleProperties(config, (c) => {
    const key = 'android.enableMinifyInReleaseBuilds';
    c.modResults = c.modResults.filter((p) => !(p.type === 'property' && p.key === key));
    c.modResults.push({ type: 'property', key, value: 'false' });
    return c;
  });
