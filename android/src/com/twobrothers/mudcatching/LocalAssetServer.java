package com.twobrothers.mudcatching;

import android.content.res.AssetManager;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class LocalAssetServer {
    private final AssetManager assets;
    private final ServerSocket serverSocket;
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private volatile boolean running = true;

    private static final int PREFERRED_PORT = 41740;

    public LocalAssetServer(AssetManager assets) throws IOException {
        this.assets = assets;
        ServerSocket sock;
        try {
            sock = new ServerSocket(PREFERRED_PORT, 32, InetAddress.getByName("127.0.0.1"));
        } catch (IOException busy) {
            sock = new ServerSocket(0, 32, InetAddress.getByName("127.0.0.1"));
        }
        this.serverSocket = sock;
        Thread acceptThread = new Thread(this::acceptLoop, "MudAssetServer");
        acceptThread.setDaemon(true);
        acceptThread.start();
    }

    public int getPort() {
        return serverSocket.getLocalPort();
    }

    public void stop() {
        running = false;
        try {
            serverSocket.close();
        } catch (IOException ignored) {
        }
        pool.shutdownNow();
    }

    private void acceptLoop() {
        while (running) {
            try {
                Socket client = serverSocket.accept();
                pool.execute(() -> handleClient(client));
            } catch (IOException e) {
                if (!running) break;
            }
        }
    }

    private void handleClient(Socket socket) {
        try (Socket s = socket) {
            s.setSoTimeout(8000);
            BufferedReader reader = new BufferedReader(new InputStreamReader(s.getInputStream()));
            String requestLine = reader.readLine();
            if (requestLine == null || requestLine.isEmpty()) return;

            String rangeHeader = null;
            String line;
            while ((line = reader.readLine()) != null && !line.isEmpty()) {
                if (line.toLowerCase(Locale.US).startsWith("range:")) {
                    rangeHeader = line.substring(6).trim();
                }
            }

            String[] parts = requestLine.split(" ");
            if (parts.length < 2) return;
            String rawPath = parts[1];
            int qIdx = rawPath.indexOf('?');
            if (qIdx >= 0) rawPath = rawPath.substring(0, qIdx);
            rawPath = URLDecoder.decode(rawPath, "UTF-8");
            if (rawPath.equals("/") || rawPath.isEmpty()) rawPath = "/index.html";
            while (rawPath.startsWith("/")) rawPath = rawPath.substring(1);
            if (rawPath.contains("..")) {
                sendSimple(s.getOutputStream(), "403 Forbidden", "text/plain", "Forbidden".getBytes());
                return;
            }

            byte[] data = readAssetBytes("www/" + rawPath);
            OutputStream out = s.getOutputStream();
            if (data == null) {
                sendSimple(out, "404 Not Found", "text/plain", ("Not found: " + rawPath).getBytes());
                return;
            }

            String mime = guessMime(rawPath);
            if (rangeHeader != null && rangeHeader.startsWith("bytes=")) {
                String spec = rangeHeader.substring(6).trim();
                String[] bounds = spec.split("-", -1);
                int start = bounds[0].isEmpty() ? 0 : Integer.parseInt(bounds[0]);
                int end = (bounds.length > 1 && !bounds[1].isEmpty())
                        ? Math.min(data.length - 1, Integer.parseInt(bounds[1]))
                        : data.length - 1;
                if (start < 0 || start >= data.length || end < start) {
                    sendSimple(out, "416 Range Not Satisfiable", "text/plain", new byte[0]);
                    return;
                }
                int len = end - start + 1;
                String headers = "HTTP/1.1 206 Partial Content\r\n"
                        + "Content-Type: " + mime + "\r\n"
                        + "Accept-Ranges: bytes\r\n"
                        + "Content-Range: bytes " + start + "-" + end + "/" + data.length + "\r\n"
                        + "Content-Length: " + len + "\r\n"
                        + "Cache-Control: no-cache\r\n"
                        + "Connection: close\r\n\r\n";
                out.write(headers.getBytes("UTF-8"));
                out.write(data, start, len);
                out.flush();
            } else {
                String headers = "HTTP/1.1 200 OK\r\n"
                        + "Content-Type: " + mime + "\r\n"
                        + "Accept-Ranges: bytes\r\n"
                        + "Content-Length: " + data.length + "\r\n"
                        + "Cache-Control: no-cache\r\n"
                        + "Connection: close\r\n\r\n";
                out.write(headers.getBytes("UTF-8"));
                out.write(data);
                out.flush();
            }
        } catch (Exception ignored) {
        }
    }

    private void sendSimple(OutputStream out, String status, String mime, byte[] body) throws IOException {
        String headers = "HTTP/1.1 " + status + "\r\n"
                + "Content-Type: " + mime + "\r\n"
                + "Content-Length: " + body.length + "\r\n"
                + "Connection: close\r\n\r\n";
        out.write(headers.getBytes("UTF-8"));
        out.write(body);
        out.flush();
    }

    private byte[] readAssetBytes(String assetPath) {
        try (InputStream in = assets.open(assetPath);
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) != -1) {
                bos.write(buf, 0, n);
            }
            return bos.toByteArray();
        } catch (IOException e) {
            return null;
        }
    }

    private static String guessMime(String path) {
        String p = path.toLowerCase(Locale.US);
        if (p.endsWith(".html")) return "text/html; charset=utf-8";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "application/javascript; charset=utf-8";
        if (p.endsWith(".css")) return "text/css; charset=utf-8";
        if (p.endsWith(".json")) return "application/json; charset=utf-8";
        if (p.endsWith(".glb")) return "model/gltf-binary";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".m4a")) return "audio/mp4";
        if (p.endsWith(".mp3")) return "audio/mpeg";
        if (p.endsWith(".wav")) return "audio/wav";
        return "application/octet-stream";
    }
}
