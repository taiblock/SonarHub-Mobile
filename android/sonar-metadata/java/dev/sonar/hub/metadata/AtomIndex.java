// SPDX-License-Identifier: Apache-2.0
package dev.sonar.hub.metadata;

/** A single MP4 parse owns its own root. No UI toolkit or observer state. */
public final class AtomIndex {
    private final AtomNode root;
    public AtomIndex(AtomNode root) {
        if (root == null || !root.isRoot()) throw new IllegalArgumentException("Root expected");
        this.root = root;
    }
    public AtomNode getRoot() { return root; }
}
