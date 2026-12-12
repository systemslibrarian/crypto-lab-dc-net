from labkit.helpers import hex, xor


def adversary(oracle) -> int:
    view = oracle.view(None)
    for index, who in enumerate(view["candidates"]):
        edges = view["edges"][who]
        if not all(edge in view["knownMasks"] for edge in edges):
            continue
        candidate_input = hex(view["broadcasts"][who])
        for edge in edges:
            candidate_input = xor(candidate_input, hex(view["knownMasks"][edge]))
        sent = any(candidate_input)
        return index if sent else 1 - index
    return 0
