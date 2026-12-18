#!/usr/bin/env node
'use strict';

const fs = require('node:fs/promises');
const constants = require('node:fs').constants;
const path = require('node:path');

const sourceDir = path.resolve(__dirname, '..');
const destinationDir = path.resolve(
  process.env.DEPLOY_DIR || '/root/iotaworx/website'
);

// Project/development content that must never be published to the web root.
const excludedDirectories = new Set([
  '.git',
  '.idea',
  '.vscode',
  '.github',
  'node_modules',
  'deploy'
]);

const excludedRootFiles = new Set([
  'package.json',
  'package-lock.json',
  'npm-shrinkwrap.json',
  '.gitignore',
  '.npmrc',
  'README.md'
]);

function shouldSkip(relativePath) {
  if (!relativePath) return false;

  const parts = relativePath.split(path.sep);
  if (parts.some((part) => excludedDirectories.has(part))) return true;
  if (parts.length === 1 && excludedRootFiles.has(parts[0])) return true;
  if (parts.at(-1) === '.DS_Store' || parts.at(-1) === 'Thumbs.db') return true;

  return false;
}

function isSameOrInside(parent, child) {
  const relativePath = path.relative(parent, child);
  return relativePath === '' || (
    relativePath !== '..' &&
    !relativePath.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relativePath)
  );
}

async function validateDestination() {
  let destinationStat;
  try {
    destinationStat = await fs.lstat(destinationDir);
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(
        `The deployment directory does not exist: ${destinationDir}. ` +
        'Create it once as root; this script will not create it.'
      );
    }
    throw error;
  }

  if (destinationStat.isSymbolicLink() || !destinationStat.isDirectory()) {
    throw new Error(`The deployment target must be an existing, real directory: ${destinationDir}`);
  }

  const [realSource, realDestination] = await Promise.all([
    fs.realpath(sourceDir),
    fs.realpath(destinationDir)
  ]);

  if (
    isSameOrInside(realSource, realDestination) ||
    isSameOrInside(realDestination, realSource)
  ) {
    throw new Error(
      'The project directory and deployment directory must be separate. ' +
      `Project: ${realSource}; destination: ${realDestination}`
    );
  }
}

async function ensureDestinationDirectory(directoryPath) {
  try {
    const stat = await fs.lstat(directoryPath);
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      throw new Error(`Refusing to write through a non-directory or symlink: ${directoryPath}`);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    // Create only missing subdirectories underneath the already-existing web root.
    // The directory owner is the deploying user; no chown/chmod is performed.
    await fs.mkdir(directoryPath);
  }
}

async function copyFileContents(sourcePath, targetPath) {
  // Open source and destination without following symbolic links. Opening an
  // existing destination with O_TRUNC replaces its contents but preserves its
  // existing owner and mode. New files are owned by the deploying user.
  const sourceHandle = await fs.open(
    sourcePath,
    constants.O_RDONLY | constants.O_NOFOLLOW
  );

  let targetHandle;
  try {
    const data = await sourceHandle.readFile();
    targetHandle = await fs.open(
      targetPath,
      constants.O_WRONLY |
        constants.O_CREAT |
        constants.O_TRUNC |
        constants.O_NOFOLLOW,
      0o666
    );
    await targetHandle.writeFile(data);
  } finally {
    await sourceHandle.close();
    if (targetHandle) await targetHandle.close();
  }
}

async function copyDirectory(sourcePath, targetPath, relativePath = '') {
  const entries = await fs.readdir(sourcePath, { withFileTypes: true });

  for (const entry of entries) {
    const childRelativePath = relativePath
      ? path.join(relativePath, entry.name)
      : entry.name;

    if (shouldSkip(childRelativePath)) continue;

    const childSourcePath = path.join(sourcePath, entry.name);
    const childTargetPath = path.join(targetPath, entry.name);
    const sourceStat = await fs.lstat(childSourcePath);

    if (sourceStat.isSymbolicLink()) {
      console.warn(`Skipping symbolic link: ${childRelativePath}`);
      continue;
    }

    if (sourceStat.isDirectory()) {
      await ensureDestinationDirectory(childTargetPath);
      await copyDirectory(childSourcePath, childTargetPath, childRelativePath);
    } else if (sourceStat.isFile()) {
      await copyFileContents(childSourcePath, childTargetPath);
      console.log(`Copied ${childRelativePath}`);
    }
    // Special files (sockets, devices, FIFOs) are intentionally ignored.
  }
}

async function main() {
  await validateDestination();

  console.log(`Copying website files to existing directory: ${destinationDir}`);
  console.log('Excluded: .git, .idea, .vscode, .github, node_modules, deploy/, and NPM metadata.');
  console.log('No files are deleted. No chown/chmod is performed.');

  await copyDirectory(sourceDir, destinationDir);

  console.log('Deployment copy complete.');
  console.log('Website: http://localhost:4000/');
  console.log('Note: files removed from the project are not automatically removed from the web root.');
}

main().catch((error) => {
  console.error(`Deployment failed: ${error.message}`);
  process.exitCode = 1;
});
