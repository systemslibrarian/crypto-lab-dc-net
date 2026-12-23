def adversary(oracle) -> int:
    view = oracle.view(None)
    for index, who in enumerate(view["candidates"]):  # index 0 is C, index 1 is E
        edges = view["edges"][who]
        # You can unmask a candidate only if you know every mask it uses.
        if not all(edge in view["knownMasks"] for edge in edges):
            continue
        # broadcast = input XOR mask XOR mask, so XOR both masks away again.
        candidate_input = hex(view["broadcasts"][who])
        for edge in edges:
            candidate_input = xor(candidate_input, hex(view["knownMasks"][edge]))
        # The sender's input is the nonzero message; every other input is zero.
        sent = any(candidate_input)
        return index if sent else 1 - index
    # No candidate can be unmasked: any answer is a coin flip.
    return 0
