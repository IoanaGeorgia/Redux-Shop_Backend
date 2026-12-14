import { Product } from '../models/Product.js';
import { ProductVariant } from '../models/ProductVariant.js';
import { OptionValue } from '../models/OptionValue.js';
import { Option } from '../models/Option.js';
import { Op } from 'sequelize';

const formatGalleryProduct = (productInstance) => {
  const product = productInstance.get({ plain: true });
  const variants = product.ProductVariants || [];

  return {
    id: product.id,
    name: product.name,
    topProduct: product.topProduct,
    price: variants[0]?.price || 0,
    image: variants[0]?.image || "",
    hasCombinations: variants.length > 1 ? 1 : 0,
    isAvailable: variants.some((v) => v.stock > 0),
  };
};


const formatAdminProduct = (productInstance) => {
  const product = productInstance.get({ plain: true });
  const variants = product.ProductVariants || [];

  return {
    id: product.id,
    name: product.name,
    description: product.description,
    topProduct: product.topProduct,
    price: variants[0]?.price || 0,
    image: variants[0]?.image || "",
    hasCombinations: variants.length > 1 ? 1 : 0,
    isAvailable: variants.some((v) => v.stock > 0),
  };
};

export const getGallery = async (req, res) => {
  try {
    const products = await Product.findAll({
      attributes: ['id', 'name', 'topProduct'],
      include: [
        {
          model: ProductVariant,
          attributes: ['id', 'price', 'image', 'stock'],
        },
      ],
      order: [
        ['createdAt', 'DESC'],
        ['id', 'ASC'],
      ],
    });

    if (!products || products.length === 0) {
      return res.status(404).json({ message: "No products found in database", data: [] });
    }

    const formattedProducts = products.map(formatGalleryProduct);

    return res.status(200).json({
      data: formattedProducts,
      message: "Products successfully fetched",
    });
  } catch (error) {
    console.error("GET /api/products/gallery Error:", error);
    return res.status(500).json({ error: error.message || "Internal Server Error" });
  }
};

export const getTopProducts = async (req, res) => {
  try {
    const products = await Product.findAll({
      where: {
        topProduct: true,
      },
      attributes: ['id', 'name', 'topProduct'],
      include: [
        {
          model: ProductVariant,
          attributes: ['id', 'price', 'image', 'stock'],
        },
      ],
    });

    if (!products || products.length === 0) {
      return res.status(404).json({ message: "No products found in database", data: [] });
    }

    const formattedProducts = products.map(formatGalleryProduct);

    return res.status(200).json({
      data: formattedProducts,
      message: "Products successfully fetched",
    });
  } catch (error) {
    console.error("GET /api/products/topProducts Error:", error);
    return res.status(500).json({ error: error.message || "Internal Server Error" });
  }
};

export const getProductById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ error: "No product ID provided" });
    }

    const product = await Product.findByPk(id, {
      include: [
        {
          model: ProductVariant,
          include: [
            {
              model: OptionValue,
              attributes: ['id', 'value', 'optionId'],
              through: { attributes: [] },
            },
          ],
        },
        {
          model: Option,
          include: [
            {
              model: OptionValue,
              attributes: ['id', 'value'],
            },
          ],
        },
      ],
    });

    if (!product) {
      return res.status(404).json({ error: "Product not found" });
    }

    const plainProduct = product.get({ plain: true });

    const rawOptions = plainProduct.Options || plainProduct.options || [];
    const rawVariants = plainProduct.ProductVariants || plainProduct.variants || [];

    const formattedOptions = rawOptions.map((opt) => ({
      id: opt.id,
      name: opt.name,
      values: (opt.OptionValues || opt.optionValues || []).map((val) => ({
        id: val.id,
        value: val.value,
      })),
    }));

    const formattedVariants = rawVariants.map((variant) => {
      const optionValues = variant.OptionValues || variant.optionValues || [];

      const combinations = {};
      optionValues.forEach((ov) => {
        const parentOption = rawOptions.find((o) => o.id === ov.optionId);
        if (parentOption) {
          combinations[parentOption.name] = ov.value;
        }
      });

      return {
        id: variant.id,
        sku: variant.sku,
        price: variant.price,
        stock: variant.stock,
        image:variant.image,
        combinations,
      };
    });

    return res.status(200).json({
      data: {
        id: plainProduct.id,
        name: plainProduct.name,
        price: plainProduct.price,
        image: rawVariants[0]?.image || "",
        description: plainProduct.description,
        options: formattedOptions,
        variants: formattedVariants,
      },
    });
  } catch (error) {
    console.error("GET /api/products/:id Error:", error);
    return res.status(500).json({ error: error.message || "Internal Server Error" });
  }
};


export const getAdminProducts = async (req, res) => {
  try {
    const products = await Product.findAll({
      attributes: ['id', 'name', 'description', 'topProduct'],
      include: [
        {
          model: ProductVariant,
          attributes: ['id', 'price', 'image', 'stock'],
        },
      ],
      order: [
        ['createdAt', 'DESC'],
        ['id', 'ASC'],
      ],
    });

    if (!products || products.length === 0) {
      return res.status(404).json({ message: "No products found in database", data: [] });
    }

    const formattedProducts = products.map(formatAdminProduct);

    return res.status(200).json({
      data: formattedProducts,
      message: "Products successfully fetched",
    });
  } catch (error) {
    console.error("GET /api/products/gallery Error:", error);
    return res.status(500).json({ error: error.message || "Internal Server Error" });
  }
};

export const deleteProduct = async (req, res) =>{

  try{

    const {id} = req.params;

    if(!id){
      return res.status(400).json({error:"No id send"})
    }

    const productToDelete = await Product.findOne({ where: { id } })

    if(!productToDelete){
      return res.status(400).json({error: "No product found with this id"})
    }

    await productToDelete.destroy()

    return res.status(200).json({essage:"Product successfully deleted"})
  }
  catch(e){
    return res.status(500).json({error:e})
  }
}


export const addProduct = async (req, res) => {
  try {
    const { name, description, price, topProduct, options, variants } = req.body;

    if (!name || price === undefined) {
      return res.status(400).json({ error: "Name and price are required" });
    }

    const product = await Product.create({
      name,
      description,
      topProduct: Boolean(topProduct),
    });

    const createdOptionsMap = new Map();
    const optionValueMap = new Map();

    if (options && Array.isArray(options)) {
      for (const optData of options) {
        if (!optData.name) continue;

        const option = await Option.create({
          name: optData.name,
          productId: product.id,
        });

        createdOptionsMap.set(optData.name, option);

        if (optData.values && Array.isArray(optData.values)) {
          for (const valStr of optData.values) {
            if (!valStr) continue;

            const optionValue = await OptionValue.create({
              value: valStr,
              optionId: option.id,
            });

            optionValueMap.set(`${optData.name}:${valStr}`, optionValue);
          }
        }
      }
    }

    if (variants && Array.isArray(variants)) {
      for (const varData of variants) {
        const variant = await ProductVariant.create({
          sku: varData.sku || null,
          price: varData.price !== undefined ? varData.price : price,
          stock: varData.stock !== undefined ? varData.stock : 0,
          image:varData.image || "",
          productId: product.id,
        });

        if (varData.combinations && typeof varData.combinations === 'object') {
          const optionValuesToLink = [];

          for (const [optionName, valueStr] of Object.entries(varData.combinations)) {
            const lookupKey = `${optionName}:${valueStr}`;
            const matchedValue = optionValueMap.get(lookupKey);

            if (matchedValue) {
              optionValuesToLink.push(matchedValue.id);
            }
          }

          if (optionValuesToLink.length > 0) {
            await variant.setOptionValues(optionValuesToLink);
          }
        }
      }
    }

    return res.status(201).json({
      message: "Product created successfully",
      productId: product.id,
    });
  } catch (error) {
    console.error("POST /api/products Error:", error);
    return res.status(500).json({ error: error.message || "Internal Server Error" });
  }
};

export const getAdminProduct = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ error: "No product ID provided" });
    }

    const product = await Product.findByPk(id, {
      include: [
        {
          model: ProductVariant,
          include: [
            {
              model: OptionValue,
              attributes: ['id', 'value', 'optionId'],
              through: { attributes: [] },
            },
          ],
        },
        {
          model: Option,
          include: [
            {
              model: OptionValue,
              attributes: ['id', 'value'],
            },
          ],
        },
      ],
    });

    if (!product) {
      return res.status(404).json({ error: "Product not found" });
    }

    const plainProduct = product.get({ plain: true });

    const rawOptions = plainProduct.Options || plainProduct.options || [];
    const rawVariants = plainProduct.ProductVariants || plainProduct.variants || [];

    const formattedOptions = rawOptions.map((opt) => ({
      id: opt.id,
      name: opt.name,
      values: (opt.OptionValues || opt.optionValues || []).map((val) => ({
        id: val.id,
        value: val.value,
      })),
    }));

    const formattedVariants = rawVariants.map((variant) => {
      const optionValues = variant.OptionValues || variant.optionValues || [];

      const combinations = {};
      optionValues.forEach((ov) => {
        const parentOption = rawOptions.find((o) => o.id === ov.optionId);
        if (parentOption) {
          combinations[parentOption.name] = ov.value;
        }
      });

      return {
        id: variant.id,
        sku: variant.sku,
        price: variant.price,
        stock: variant.stock,
        image: variant.image || "",
        combinations,
      };
    });

    return res.status(200).json({
      data: {
        id: plainProduct.id,
        name: plainProduct.name,
        price: plainProduct.price,
        description: plainProduct.description,
        topProduct: plainProduct.topProduct,
        isAvailable: plainProduct.isAvailable,
        options: formattedOptions,
        variants: formattedVariants,
      },
    });
  } catch (error) {
    console.error("GET /api/admin/product/:id Error:", error);
    return res.status(500).json({ error: error.message || "Internal Server Error" });
  }
};

export const editAdminProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, price, topProduct, isAvailable, options, variants } = req.body;

    if (!id) {
      return res.status(400).json({ error: "No product ID provided" });
    }

    const product = await Product.findByPk(id);
    if (!product) {
      return res.status(404).json({ error: "Product not found" });
    }

    await product.update({
      name: name !== undefined ? name : product.name,
      description: description !== undefined ? description : product.description,
      price: price !== undefined ? price : product.price,
      topProduct: topProduct !== undefined ? Boolean(topProduct) : product.topProduct
    });

    await OptionValue.destroy({
      where: {
        optionId: (await Option.findAll({ where: { productId: id } })).map(opt => opt.id)
      }
    });
    await Option.destroy({ where: { productId: id } });

    const createdOptionsMap = new Map();
    const optionValueMap = new Map();

    if (options && Array.isArray(options)) {
      for (const optData of options) {
        if (!optData.name) continue;

        const option = await Option.create({
          name: optData.name,
          productId: id,
        });

        createdOptionsMap.set(optData.name, option);

        if (optData.values && Array.isArray(optData.values)) {
          for (const valStr of optData.values) {
            if (!valStr) continue;

            const optionValue = await OptionValue.create({
              value: valStr,
              optionId: option.id,
            });

            optionValueMap.set(`${optData.name}:${valStr}`, optionValue);
          }
        }
      }
    }

    const existingVariants = await ProductVariant.findAll({ where: { productId: id } });
    for (const v of existingVariants) {
      await v.setOptionValues([]);
    }
    await ProductVariant.destroy({ where: { productId: id } });

    if (variants && Array.isArray(variants)) {
      for (const varData of variants) {
        const variant = await ProductVariant.create({
          sku: varData.sku || null,
          price: varData.price !== undefined ? varData.price : price,
          stock: varData.stock !== undefined ? varData.stock : 0,
          image: varData.image || null,
          productId: id,
        });

        if (varData.combinations && typeof varData.combinations === 'object') {
          const optionValuesToLink = [];

          for (const [optionName, valueStr] of Object.entries(varData.combinations)) {
            const lookupKey = `${optionName}:${valueStr}`;
            const matchedValue = optionValueMap.get(lookupKey);

            if (matchedValue) {
              optionValuesToLink.push(matchedValue.id);
            }
          }

          if (optionValuesToLink.length > 0) {
            await variant.setOptionValues(optionValuesToLink);
          }
        }
      }
    }

    return res.status(200).json({
      message: "Product updated successfully",
      productId: product.id,
    });
  } catch (error) {
    console.error("PUT /api/admin/editProduct/:id Error:", error);
    return res.status(500).json({ error: error.message || "Internal Server Error" });
  }
};


export const searchProducts = async (req, res) => {
  try {
    const { q } = req.query;
    

    if (!q || q.trim() === '') {
      return res.status(200).json({ data: [] });
    }

    const products = await Product.findAll({
      where: {
        name: {
          [Op.iLike]: `%${q}%`
        }
      },
      limit: 5, 
      attributes: ['id', 'name'] 
    });

    return res.status(200).json({ data: products });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Internal Server Error" });
  }
};