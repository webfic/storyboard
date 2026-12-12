import * as vscode from 'vscode';

import { ExtensionApplication } from '@/bootstrap/extensionApplication';

let application: ExtensionApplication | undefined;

export function activate(context: vscode.ExtensionContext): void {
  application = new ExtensionApplication();
  application.initialize(context);
}

export function deactivate(): void {
  application?.dispose();
  application = undefined;
}
