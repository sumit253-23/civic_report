const Complaint = require("../models/Complaint");
const { answerSupportQuestion } = require("../services/aiService");

const chatWithSupport = async (req, res) => {
  const question = req.body.question?.trim();

  if (!question || question.length > 500) {
    return res.status(400).json({
      success: false,
      message: "Enter a support question with at most 500 characters.",
    });
  }

  try {
    // Only minimal metadata from the logged-in citizen's own complaints is shared.
    const complaints = await Complaint.find({ citizen: req.user._id })
      .select("_id category status department priority createdAt")
      .sort({ createdAt: -1 })
      .limit(5)
      .lean();

    const safeComplaints = complaints.map((complaint) => ({
      id: complaint._id.toString(),
      category: complaint.category,
      status: complaint.status,
      department: complaint.department,
      priority: complaint.priority,
    }));

    const result = await answerSupportQuestion(question, safeComplaints);
    res.status(200).json({ success: true, ...result });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Unable to process the support question.",
    });
  }
};

module.exports = { chatWithSupport };
