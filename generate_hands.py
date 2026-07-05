import itertools
import json

def get_valid_mahjong_signatures_with_yakus():
    """Generates all 13,277 valid single-suit Mahjong hands and maps their yakus."""
    hands_yakus = {}
    
    melds = []
    for i in range(7):
        m = [0]*9
        m[i] = m[i+1] = m[i+2] = 1
        melds.append(tuple(m))
    for i in range(9):
        m = [0]*9
        m[i] = 3
        melds.append(tuple(m))
        
    for chosen_melds_indices in itertools.combinations_with_replacement(range(16), 4):
        base_counts = [sum(x) for x in zip(*[melds[i] for i in chosen_melds_indices])]
        for p in range(9):
            counts = tuple(base_counts[i] + (2 if i == p else 0) for i in range(9))
            if all(c <= 4 for c in counts):
                if counts not in hands_yakus:
                    hands_yakus[counts] = set()
                
                chows = [i for i in chosen_melds_indices if i <= 6]
                pungs = [i for i in chosen_melds_indices if i >= 7]
                
                if len(chows) == 4: hands_yakus[counts].add("pinfu")
                if len(pungs) == 4: hands_yakus[counts].add("toitoi")
                if all(m in {0, 6, 7, 15} for m in chosen_melds_indices) and p in {0, 8}:
                    hands_yakus[counts].add("junchan")
                if 0 in chows and 3 in chows and 6 in chows: hands_yakus[counts].add("iitsu")
                
                chow_freq = {c: chows.count(c) for c in set(chows)}
                num_pairs = sum(freq // 2 for freq in chow_freq.values())
                if num_pairs == 1: hands_yakus[counts].add("iipeiko")
                elif num_pairs == 2: hands_yakus[counts].add("ryanpeiko")

    for chosen_pairs in itertools.combinations(range(9), 7):
        counts = [0]*9
        for p in chosen_pairs: counts[p] = 2
        counts = tuple(counts)
        if counts not in hands_yakus: hands_yakus[counts] = set()
        if "ryanpeiko" not in hands_yakus[counts]:
            hands_yakus[counts].add("chiitoi")
        
    for counts in hands_yakus:
        if counts[0] == 0 and counts[8] == 0:
            hands_yakus[counts].add("tan'yao")
        if counts[0] >= 3 and counts[8] >= 3 and all(c >= 1 for c in counts):
            hands_yakus[counts].add("churen")
        if "toitoi" in hands_yakus[counts] and "iipeiko" in hands_yakus[counts]:
            hands_yakus[counts].remove("iipeiko")
            
    return sorted(list(hands_yakus.items()))

print("Generating valid Mahjong combinations...")
signatures = get_valid_mahjong_signatures_with_yakus()

string_to_yaku = {}
for counts, yakus in signatures:
    # Build the sorted string representation (e.g. "11123456789999")
    hand_str = "".join([str(i+1) * count for i, count in enumerate(counts)])
    string_to_yaku[hand_str] = list(yakus)

with open("hands_data.js", "w", encoding="utf-8") as f:
    f.write("window.VALID_HANDS = ")
    json.dump(string_to_yaku, f)
    f.write(";\n")

print("Generated hands_data.js successfully!")
