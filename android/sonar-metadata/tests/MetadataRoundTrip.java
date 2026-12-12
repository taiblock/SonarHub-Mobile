// SPDX-License-Identifier: Apache-2.0
// Test disposable fixture copies only. This never writes the supplied input file.
import dev.sonar.hub.metadata.AtomNode;
import dev.sonar.hub.metadata.AtomIndex;
import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Enumeration;
import java.util.List;
import java.util.NoSuchElementException;
import org.jaudiotagger.audio.AudioFile;
import org.jaudiotagger.audio.AudioFileIO;
import org.jaudiotagger.tag.FieldKey;
import org.jaudiotagger.tag.Tag;

public final class MetadataRoundTrip {
    private static void check(boolean value, String reason) {
        if (!value) throw new AssertionError(reason);
    }

    private static void tree() {
        AtomNode top = new AtomNode();
        AtomNode meta = new AtomNode("meta");
        AtomNode tags = new AtomNode("ilst");
        AtomNode pad = new AtomNode("free");
        AtomNode data = new AtomNode("mdat");
        meta.add(tags);
        top.add(meta);
        meta.add(pad);
        top.add(data);
        check(new AtomIndex(top).getRoot() == top, "new root");
        check(top.isRoot() && !pad.isRoot() && pad.getLevel() == 2, "levels");
        check(pad.getParent() == meta && tags.getPreviousSibling() == null, "parent");
        check(data.getPreviousSibling() == meta && pad.getPreviousSibling() == tags, "sibling");
        Enumeration<AtomNode> it = top.preorderEnumeration();
        List<Object> order = new ArrayList<>();
        while (it.hasMoreElements()) order.add(it.nextElement().getUserObject());
        check(order.equals(Arrays.asList(null, "meta", "ilst", "free", "mdat")), "atom order");
        try { it.nextElement(); throw new AssertionError("missing end"); } catch (NoSuchElementException expected) {}
        try { data.add(top); throw new AssertionError("cycle"); } catch (IllegalArgumentException expected) {}
        try { top.add(tags); throw new AssertionError("two parents"); } catch (IllegalArgumentException expected) {}
        System.out.println("PASS atom index");
    }

    public static void main(String[] args) throws Exception {
        tree();
        for (String path : args) {
            File input = new File(path);
            if (!input.isFile()) throw new IllegalArgumentException("Missing fixture");
            File target = new File(input.getParentFile(), "edited-" + input.getName());
            Files.copy(input.toPath(), target.toPath());
            if (input.getName().startsWith("bad-")) {
                boolean rejected = false;
                try { AudioFileIO.read(target); } catch (Exception expected) { rejected = true; }
                check(rejected, "invalid metadata accepted");
                System.out.println("PASS invalid " + input.getName());
                continue;
            }
            AudioFile file = AudioFileIO.read(target);
            check("SonarFixture".equals(file.getTag().getFirst(FieldKey.TITLE)), "initial title");
            for (String text : new String[] { "音枢标签与封面 / " + "abc".repeat(400), "短标题" }) {
                Tag tag = file.getTagOrCreateAndSetDefault();
                tag.setField(FieldKey.TITLE, text);
                tag.setField(FieldKey.ARTIST, "本机测试");
                tag.setField(FieldKey.LYRICS, "第一行\n第二行");
                File cover = new File(System.getProperty("sonar.test.cover"));
                org.jaudiotagger.tag.images.Artwork art =
                    org.jaudiotagger.tag.images.ArtworkFactory.createArtworkFromFile(cover);
                if (tag instanceof org.jaudiotagger.tag.flac.FlacTag) {
                    // The native bridge uses the explicit FLAC field instead of desktop image decoding.
                    org.jaudiotagger.tag.flac.FlacTag flac = (org.jaudiotagger.tag.flac.FlacTag) tag;
                    flac.setField(flac.createArtworkField(art.getBinaryData(), art.getPictureType(),
                        art.getMimeType(), art.getDescription(), art.getWidth(), art.getHeight(), 0,
                        "image/jpeg".equals(art.getMimeType()) ? 24 : 32));
                } else {
                    tag.setField(art);
                }
                file.commit();
                file = AudioFileIO.read(target);
                check(Arrays.equals(Files.readAllBytes(cover.toPath()), file.getTag().getFirstArtwork().getBinaryData()), "artwork readback");
                check(text.equals(file.getTag().getFirst(FieldKey.TITLE)), "title readback");
                check("本机测试".equals(file.getTag().getFirst(FieldKey.ARTIST)), "artist readback");
                check("第一行\n第二行".equals(file.getTag().getFirst(FieldKey.LYRICS)), "lyrics readback");
            }
            System.out.println("PASS tags " + input.getName());
        }
    }
}
