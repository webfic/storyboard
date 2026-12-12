import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';

const requireFromWorkingDirectory = createRequire(path.join(process.cwd(), 'package.json'));

export default requireFromWorkingDirectory('typescript');
