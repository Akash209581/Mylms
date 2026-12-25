import dns from 'node:dns';
import net from 'node:net';
try {
  dns.setDefaultResultOrder('ipv4first');
} catch (e) {}
try {
  if (typeof (net as any).setDefaultAutoSelectFamily === 'function') {
    (net as any).setDefaultAutoSelectFamily(false);
  }
} catch (e) {}

import { trustedOrigins, protectMutationOrigin, isOriginTrusted } from './common/request-origin';
import { ResponsePrivacyInterceptor } from './common/response-privacy.interceptor';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { HttpExceptionFilter } from './common/http-exception.filter';
const cookieParser = require('cookie-parser');
let compression: any;
try {
  compression = require('compression');
} catch (e) {
  console.warn('[Server] Optional "compression" module not installed; skipping compression middleware.');
}
import { clearAuthCache } from './common/jwt.strategy';
async function bootstrap() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error('DATABASE_URL is missing. Add it in .env before starting LMS-backend.');
  }
  try {
    const host = new URL(dbUrl).host;
    const mode = dbUrl.includes('-pooler') ? 'neon-pooler' : 'direct-or-local';
    console.log(`[DB] Startup target host=${host}, mode=${mode}`);
  } catch {
    console.warn('[DB] DATABASE_URL is not a valid URL. Connection may fail at startup.');
  }
  const app = await NestFactory.create(AppModule);
  // nginx runs on this machine; only it may tell us the visitor's real address.
  app.getHttpAdapter().getInstance().set('trust proxy', 'loopback');
  if (compression) {
    app.use(compression());
  }
  app.use(cookieParser());
  app.use((req: any, res: any, next: any) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) res.on('finish', clearAuthCache);
    next();
  });
  // Increase payload size limit for base64 images
  const express = require('express');
  const path = require('path');
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));
  const allowedOrigins = trustedOrigins();
  app.use(protectMutationOrigin(allowedOrigins));
  app.enableCors({
    origin: (origin, callback) => callback(null, !origin || isOriginTrusted(origin, allowedOrigins)),
    credentials: true,
  });
  app.useGlobalInterceptors(new ResponsePrivacyInterceptor());
  // Use UPLOADS_DIR env var for persistent disk support on Render
  // Set UPLOADS_DIR=/var/data/uploads in Render environment to use persistent disk
  const uploadsDir = process.env.UPLOADS_DIR || path.join(process.cwd(), 'uploads');
  const fs = require('fs');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
    console.log(`📁 Created uploads directory: ${uploadsDir}`);
  }
  console.log(`📁 Serving uploads from: ${uploadsDir}`);

  // Uploaded files are attacker-influenced content served from the API origin,
  // where the auth cookie lives. nosniff stops MIME confusion, the sandbox CSP
  // stops scripts inside an SVG/XML that a viewer navigates to directly, and
  // markup types are forced to download since nothing here needs them inline.
  const INLINE_UNSAFE = /\.(html?|xhtml|xml|svgz?)$/i;
  const STATIC_IMAGE_EXTS = /\.(png|jpe?g|gif|webp|svg|ico)$/i;
  app.use(
    '/uploads',
    express.static(uploadsDir, {
      maxAge: '7d',
      setHeaders: (res, filePath) => {
        const origin = res.req?.headers?.origin as string | undefined;
        if (origin && isOriginTrusted(origin, allowedOrigins)) {
          res.setHeader('Access-Control-Allow-Origin', origin);
          res.setHeader('Vary', 'Origin');
        }
        res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
        if (INLINE_UNSAFE.test(filePath)) {
          res.setHeader('Content-Disposition', 'attachment');
        }
        if (STATIC_IMAGE_EXTS.test(filePath)) {
          res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
        }
      },
    }),
  );

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new HttpExceptionFilter());
  const port = process.env.PORT || 3003;
  await app.listen(port);
  console.log(`LMS Backend running on port ${port}`);
}
bootstrap();
 
