import { app } from 'electron';

import { DesktopApplication } from '@/main/desktopApplication';

const desktop: DesktopApplication = new DesktopApplication({ bundleDirectory: __dirname });

app.on('window-all-closed', () => {
  void desktop.dispose().finally(() => app.quit());
});

void app.whenReady().then(() => desktop.start());
