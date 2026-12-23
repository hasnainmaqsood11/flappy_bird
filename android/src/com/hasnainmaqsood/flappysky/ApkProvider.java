package com.hasnainmaqsood.flappysky;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Hands the downloaded update APK to Android's installer. It serves exactly
 * one file, read-only, and only to apps the game grants access to (the
 * installer), so nothing else on the phone can read the app's files.
 */
public class ApkProvider extends ContentProvider {

    static final String AUTHORITY = "com.hasnainmaqsood.flappysky.apk";
    static final String MIME = "application/vnd.android.package-archive";

    static Uri uri() {
        return Uri.parse("content://" + AUTHORITY + "/" + GameUpdater.APK_FILE);
    }

    private File file() throws FileNotFoundException {
        if (getContext() == null) throw new FileNotFoundException();
        File f = GameUpdater.get(getContext()).apkFile();
        if (!f.isFile()) throw new FileNotFoundException();
        return f;
    }

    private static boolean isOurFile(Uri uri) {
        return uri != null && ("/" + GameUpdater.APK_FILE).equals(uri.getPath());
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!isOurFile(uri) || !"r".equals(mode)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(file(), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public String getType(Uri uri) {
        return isOurFile(uri) ? MIME : null;
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] args, String sort) {
        if (!isOurFile(uri)) return null;
        MatrixCursor c = new MatrixCursor(new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        long size = 0;
        try {
            size = file().length();
        } catch (FileNotFoundException ignored) {
            // report 0
        }
        c.addRow(new Object[] {GameUpdater.APK_FILE, size});
        return c;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int delete(Uri uri, String selection, String[] args) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] args) {
        throw new UnsupportedOperationException();
    }
}
