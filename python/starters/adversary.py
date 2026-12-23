def adversary(oracle) -> int:
    view = oracle.view(None)
    # view is a dict. Try print(view) once to see all of it.
    # view["broadcasts"]["C"]   C's broadcast, as hex text
    # view["edges"]["C"]        the names of the two masks that C uses
    # view["knownMasks"]        only the masks that your coalition knows, as hex text
    # hex(text) turns hex text into bytes; xor(a, b) XORs two byte strings.
    # TODO: decide who sent. Return 0 for C or 1 for E.
    return 0
