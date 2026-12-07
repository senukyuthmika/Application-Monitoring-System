const authorizeRole = (...allowedRoles)=>{


    return (req,res,next)=>{


        if(!req.user){

            return res.status(401).json({
                message:"User authentication required"
            });

        }


        const userRole = String(req.user.role || "").toUpperCase();
        const normalizedAllowedRoles = allowedRoles.map((r) => String(r).toUpperCase());

        if(!normalizedAllowedRoles.includes(userRole)){
            return res.status(403).json({
                message:"Access denied. Insufficient permissions"
            });
        }


        next();

    };


};


module.exports = authorizeRole;