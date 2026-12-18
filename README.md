# IoTAWorx website release and deployment

This repository contains a static website. There is no frontend build step and no runtime web application. Nginx serves the published files directly.

## Release from the development machine

Run these commands from the repository root, where this `package.json` is located:

```bash
npm pack
```

This creates `iotaworx-website-deploy-1.0.0.tgz` (the filename follows the package name and version). The npm `files` allowlist includes only the website content and deployment helper. Git metadata, IDE settings, and other development files are not included in the tarball.

Transfer the tarball to the host:

```bash
scp iotaworx-website-deploy-1.0.0.tgz deploy-user@your-host:/tmp/
```

## Install and deploy on the host

Run this as the normal deploy user, **not with sudo**:

```bash
npm install --global --prefix "$HOME/.local" \
  /tmp/iotaworx-website-deploy-1.0.0.tgz
```

The package's `postinstall` hook detects a global installation and copies the website to `/root/iotaworx/website`. No separate deploy command is needed. To run a later manual deployment, use:

```bash
"$HOME/.local/bin/iotaworx-deploy"
```

Add `$HOME/.local/bin` to `PATH` if you want to invoke `iotaworx-deploy` without its full path.

The destination can be overridden for a manual deployment:

```bash
DEPLOY_DIR=/path/to/an/existing/webroot "$HOME/.local/bin/iotaworx-deploy"
```

## What the deployment does

- Requires `/root/iotaworx/website` to already exist. It never creates, removes, or replaces the web-root directory.
- Copies the packaged website files into the existing web root.
- Does not delete files removed from a previous release.
- Does not run `chown` or `chmod` and does not deliberately change existing file ownership or permissions.
- Existing destination files are overwritten in place; newly created files and subdirectories are owned by the deploy user.
- Skips symbolic links and special files.
- Nginx configuration does not need a reload for static file updates.

The package uses a strict npm `files` allowlist. Current included website content is `index.html`, `.nojekyll`, `assets/`, `photos/`, and `products/`. Add any new top-level website resources (for example, `favicon.ico`, `robots.txt`, or `sitemap.xml`) to the `files` array in `package.json` before running `npm pack`.

## One-time host setup

Create the web root once as root, not during deployment:

```bash
sudo install -d -o root -g root -m 0755 /root/iotaworx/website
```

The deploy user needs write/traverse access to the web root, while the Nginx worker needs traverse access through `/root` and read/traverse access to the website. Keep `/root` private; do not change it to mode `755` just to make the site readable.

On Ubuntu/Debian, use ACLs (replace `DEPLOY_USER` if needed, and replace `www-data` if your Nginx worker runs as another user):

```bash
sudo apt install -y acl
DEPLOY_USER=your-deploy-user
NGINX_USER=www-data

sudo setfacl -m u:${DEPLOY_USER}:--x,u:${NGINX_USER}:--x /root /root/iotaworx
sudo setfacl -R -m u:${DEPLOY_USER}:rwX,u:${NGINX_USER}:r-X /root/iotaworx/website
sudo find /root/iotaworx/website -type d \
  -exec setfacl -m d:u:${NGINX_USER}:rx {} +
```

Check the Nginx worker account in `/etc/nginx/nginx.conf`. The deploy account also needs read access to the uploaded `.tgz` file. The deployment script itself never changes ownership or permissions.
