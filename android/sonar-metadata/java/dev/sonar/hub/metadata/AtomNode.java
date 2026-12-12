// SPDX-License-Identifier: Apache-2.0
package dev.sonar.hub.metadata;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Enumeration;

/** Append-only index entry for the MP4 parser. Built directly from box nesting and file order. */
public final class AtomNode {
    private final Object value;
    private AtomNode container;
    private AtomNode previous;
    private ArrayList<AtomNode> entries;

    public AtomNode() { this(null); }
    public AtomNode(Object header) { value = header; }
    public Object getUserObject() { return value; }
    public boolean isRoot() { return container == null; }
    public AtomNode getParent() { return container; }
    public AtomNode getPreviousSibling() { return previous; }

    public void add(AtomNode next) {
        if (next == null || next.container != null) throw new IllegalArgumentException("Invalid atom owner");
        for (AtomNode p = this; p != null; p = p.container) {
            if (p == next) throw new IllegalArgumentException("Circular MP4 atom");
        }
        if (entries == null) entries = new ArrayList<>(2);
        next.container = this;
        if (!entries.isEmpty()) next.previous = entries.get(entries.size() - 1);
        entries.add(next);
    }

    public int getLevel() {
        int depth = 0;
        for (AtomNode p = container; p != null; p = p.container) depth++;
        return depth;
    }

    public Enumeration<AtomNode> preorderEnumeration() {
        final ArrayDeque<AtomNode> todo = new ArrayDeque<>();
        todo.push(this);
        return new Enumeration<AtomNode>() {
            public boolean hasMoreElements() { return !todo.isEmpty(); }
            public AtomNode nextElement() {
                AtomNode current = todo.pop();
                if (current.entries != null) {
                    for (int i = current.entries.size() - 1; i >= 0; i--) todo.push(current.entries.get(i));
                }
                return current;
            }
        };
    }
}
