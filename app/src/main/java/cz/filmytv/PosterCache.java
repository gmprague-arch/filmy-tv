package cz.filmytv;

import android.net.Uri;
import android.webkit.WebResourceResponse;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;

/** Plakáty uložené v televizi, nejdéle nepoužité se mažou nad 200 MB. */
class PosterCache {
    private static final long LIMIT = 200L * 1024 * 1024;
    private final File dir;
    private int added;

    PosterCache(File cacheDir) {
        dir = new File(cacheDir, "posters");
        dir.mkdirs();
        trim();
    }

    WebResourceResponse get(Uri uri) {
        if (!"image.tmdb.org".equals(uri.getHost())) return null;
        File file = new File(dir, uri.getPath().replace('/', '_'));
        try {
            if (!file.exists()) download(uri.toString(), file);
            file.setLastModified(System.currentTimeMillis());
            return new WebResourceResponse("image/jpeg", null, new FileInputStream(file));
        } catch (Exception e) {
            return null; // WebView si obrázek stáhne sám
        }
    }

    private void download(String url, File target) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(10000);
        c.setReadTimeout(15000);
        File part = File.createTempFile("part", null, dir);
        try {
            try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(part)) {
                byte[] buffer = new byte[16384];
                for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
            }
            if (!part.renameTo(target)) throw new Exception("rename");
        } finally {
            part.delete();
        }
        synchronized (this) {
            if (++added % 100 == 0) trim();
        }
    }

    private synchronized void trim() {
        File[] files = dir.listFiles();
        if (files == null) return;
        long total = 0;
        for (File f : files) total += f.length();
        Arrays.sort(files, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
        for (int i = 0; total > LIMIT && i < files.length; i++) {
            total -= files[i].length();
            files[i].delete();
        }
    }
}
