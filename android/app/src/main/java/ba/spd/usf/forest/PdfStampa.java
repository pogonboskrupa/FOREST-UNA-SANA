package ba.spd.usf.forest;

import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/** Gotov PDF predaje Android okviru za štampanje bez izmjene (listovi su već u pravoj veličini). */
class PdfStampa extends PrintDocumentAdapter {
    private final File fajl;
    private final String naziv;

    PdfStampa(File fajl, String naziv) { this.fajl = fajl; this.naziv = naziv; }

    @Override
    public void onLayout(PrintAttributes stari, PrintAttributes novi, CancellationSignal prekid, LayoutResultCallback cb, Bundle extras) {
        if (prekid.isCanceled()) { cb.onLayoutCancelled(); return; }
        PrintDocumentInfo info = new PrintDocumentInfo.Builder(naziv + ".pdf")
                .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                .setPageCount(PrintDocumentInfo.PAGE_COUNT_UNKNOWN).build();
        cb.onLayoutFinished(info, !novi.equals(stari));
    }

    @Override
    public void onWrite(PageRange[] stranice, ParcelFileDescriptor cilj, CancellationSignal prekid, WriteResultCallback cb) {
        try (InputStream in = new FileInputStream(fajl); OutputStream out = new FileOutputStream(cilj.getFileDescriptor())) {
            byte[] b = new byte[65536];
            int n;
            while ((n = in.read(b)) > 0) {
                if (prekid.isCanceled()) { cb.onWriteCancelled(); return; }
                out.write(b, 0, n);
            }
            cb.onWriteFinished(new PageRange[]{PageRange.ALL_PAGES});
        } catch (Exception e) { cb.onWriteFailed(e.getMessage()); }
    }
}
