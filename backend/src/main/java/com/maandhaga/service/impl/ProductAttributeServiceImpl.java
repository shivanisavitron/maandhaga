package com.maandhaga.service.impl;

import java.util.List;
import java.util.Locale;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.ColorRequest;
import com.maandhaga.dto.request.SizeRequest;
import com.maandhaga.dto.response.ColorDto;
import com.maandhaga.dto.response.SizeDto;
import com.maandhaga.entity.ProductColor;
import com.maandhaga.entity.ProductSize;
import com.maandhaga.exception.ConflictException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.mapper.CatalogMapper;
import com.maandhaga.repository.ProductColorRepository;
import com.maandhaga.repository.ProductSizeRepository;
import com.maandhaga.repository.ProductVariantRepository;
import com.maandhaga.service.ProductAttributeService;

@Service
public class ProductAttributeServiceImpl implements ProductAttributeService {

    private final ProductSizeRepository sizeRepository;
    private final ProductColorRepository colorRepository;
    private final ProductVariantRepository variantRepository;
    private final CatalogMapper mapper;

    public ProductAttributeServiceImpl(ProductSizeRepository sizeRepository, ProductColorRepository colorRepository,
            ProductVariantRepository variantRepository, CatalogMapper mapper) {
        this.sizeRepository = sizeRepository;
        this.colorRepository = colorRepository;
        this.variantRepository = variantRepository;
        this.mapper = mapper;
    }

    @Override
    @Transactional(readOnly = true)
    public List<SizeDto> listSizes() {
        return sizeRepository.findAllByOrderBySortOrderAscIdAsc().stream().map(mapper::toSize).toList();
    }

    @Override
    @Transactional
    public SizeDto createSize(SizeRequest r) {
        String label = r.label().trim();
        if (sizeRepository.existsByLabelIgnoreCase(label)) {
            throw new ConflictException("SIZE_EXISTS", "Size '" + label + "' already exists");
        }
        ProductSize s = new ProductSize();
        s.setLabel(label.toUpperCase(Locale.ROOT));
        s.setSortOrder(r.sortOrder() == null ? nextSizeOrder() : r.sortOrder());
        return mapper.toSize(sizeRepository.save(s));
    }

    @Override
    @Transactional
    public SizeDto updateSize(Long id, SizeRequest r) {
        ProductSize s = sizeRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("SIZE_NOT_FOUND", "Size not found"));
        String label = r.label().trim();
        if (sizeRepository.existsByLabelIgnoreCaseAndIdNot(label, id)) {
            throw new ConflictException("SIZE_EXISTS", "Size '" + label + "' already exists");
        }
        s.setLabel(label.toUpperCase(Locale.ROOT));
        if (r.sortOrder() != null) {
            s.setSortOrder(r.sortOrder());
        }
        return mapper.toSize(sizeRepository.save(s));
    }

    @Override
    @Transactional
    public void deleteSize(Long id) {
        ProductSize s = sizeRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("SIZE_NOT_FOUND", "Size not found"));
        if (variantRepository.existsBySizeId(id)) {
            throw new ConflictException("SIZE_IN_USE", "Size '" + s.getLabel() + "' is used by product variants");
        }
        sizeRepository.delete(s);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ColorDto> listColors() {
        return colorRepository.findAllByOrderByNameAsc().stream().map(mapper::toColor).toList();
    }

    @Override
    @Transactional
    public ColorDto createColor(ColorRequest r) {
        String name = r.name().trim();
        if (colorRepository.existsByNameIgnoreCase(name)) {
            throw new ConflictException("COLOR_EXISTS", "Colour '" + name + "' already exists");
        }
        ProductColor c = new ProductColor();
        c.setName(name);
        c.setHexCode(r.hexCode().toUpperCase(Locale.ROOT));
        return mapper.toColor(colorRepository.save(c));
    }

    @Override
    @Transactional
    public ColorDto updateColor(Long id, ColorRequest r) {
        ProductColor c = colorRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("COLOR_NOT_FOUND", "Colour not found"));
        String name = r.name().trim();
        if (colorRepository.existsByNameIgnoreCaseAndIdNot(name, id)) {
            throw new ConflictException("COLOR_EXISTS", "Colour '" + name + "' already exists");
        }
        c.setName(name);
        c.setHexCode(r.hexCode().toUpperCase(Locale.ROOT));
        return mapper.toColor(colorRepository.save(c));
    }

    @Override
    @Transactional
    public void deleteColor(Long id) {
        ProductColor c = colorRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("COLOR_NOT_FOUND", "Colour not found"));
        if (variantRepository.existsByColorId(id)) {
            throw new ConflictException("COLOR_IN_USE", "Colour '" + c.getName() + "' is used by product variants");
        }
        colorRepository.delete(c);
    }

    private int nextSizeOrder() {
        return sizeRepository.findAllByOrderBySortOrderAscIdAsc().stream()
                .mapToInt(ProductSize::getSortOrder).max().orElse(0) + 10;
    }
}
