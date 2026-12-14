import { Contact } from '../models/index.js';

export const createContact = async (req, res) => {
  try {
    const { email, message, name } = req.body;

    if (!email || !message || !name) {
      return res.status(400).json({ error: "Email, name, and message are required" });
    }

    const newContact = await Contact.create({ email, message, name });

    if (!newContact) {
      return res.status(400).json({ error: "Could not save data in database" });
    }

    return res.status(200).json({ message: "Answer successfully recorded in the database" });
  } catch (error) {
    return res.status(500).json({ error: "Internal Server Error" });
  }
};

export const getContactSubmissions = async (req, res) => {
  try{

    if(!req.session || !req.session.user){
      return res.status(400).json({ error: "Neautorizat. Trebuie sa fii logat sa accesezi acest endpoint" });
    }

    const data = await Contact.findAll({order: [['createdAt', 'DESC']]})

    if(data.length === 0){
      return res.status(400).json({error:"No contact submissions found"})
    }

    return res.status(200).json({message:"Successfully retrieven the submissions", data:data})


  }catch(error){
    return res.status(500).json({error:"Internal server error"})
  }
}

export const deleteContactSubmission = async (req, res) => {
  try{
      if(!req.session || !req.session.user){
      return res.status(400).json({ error: "Neautorizat. Trebuie sa fii logat sa accesezi acest endpoint" });
    }

    const {deleteContactId} = req.params

    if(!deleteContactId){
      return res.status(400).json({error:"Submission id is required"})
    }

    const submissiontoDelete = await Contact.findByPk(deleteContactId)

    if(!submissiontoDelete){
      return res.status(400).json({error:"No submission found with this id in the database"})
    }

    await submissiontoDelete.destroy()

    return res.status(200).json({message:"Submission successfully deleted"})


  }catch(error){
    return res.status(500).json({error:"Internal server error"})
  }
}