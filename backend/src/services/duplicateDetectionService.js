const Complaint = require("../models/Complaint");

const toWords = (text = "") => {
  return new Set(
    text.toLowerCase().match(/[a-z0-9]{3,}/g) || []
  );
};

const similarityScore = (firstText, secondText) => {
  const firstWords = toWords(firstText);
  const secondWords = toWords(secondText);
  const sharedWords = [...firstWords].filter((word) => secondWords.has(word));
  const totalWords = new Set([...firstWords, ...secondWords]).size;

  return totalWords ? sharedWords.length / totalWords : 0;
};

const findPotentialDuplicate = async ({ description, department, address }) => {
  try {
    const recentComplaints = await Complaint.find({
      department,
      status: { $nin: ["Resolved", "Rejected"] },
    })
      .select("description location createdAt")
      .sort({ createdAt: -1 })
      .limit(100);

    const normalizedAddress = address?.trim().toLowerCase() || "";
    let bestMatch = null;

    for (const complaint of recentComplaints) {
      const descriptionScore = similarityScore(description, complaint.description);
      const existingAddress = complaint.location?.address?.trim().toLowerCase() || "";
      const isSameLocation = normalizedAddress && existingAddress && (
        normalizedAddress.includes(existingAddress) || existingAddress.includes(normalizedAddress)
      );
      const score = isSameLocation ? Math.max(descriptionScore, 0.75) : descriptionScore;

      if (!bestMatch || score > bestMatch.score) {
        bestMatch = { complaintId: complaint._id, score };
      }
    }

    const isDuplicate = bestMatch && bestMatch.score >= 0.6;
    return {
      isDuplicate: Boolean(isDuplicate),
      complaintId: isDuplicate ? bestMatch.complaintId : null,
      score: isDuplicate ? Number(bestMatch.score.toFixed(2)) : 0,
    };
  } catch (error) {
    console.error("Duplicate detection failed:", error.message);
    return { isDuplicate: false, complaintId: null, score: 0 };
  }
};

module.exports = { findPotentialDuplicate };
