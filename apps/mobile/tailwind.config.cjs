const path = require('path');
const screensConfig = require('@storyboard/story-ui/tailwind.config.cjs');

module.exports = {
  ...screensConfig,
  content: [...screensConfig.content, path.join(__dirname, 'src/ui/**/*.{ts,tsx}')],
};
