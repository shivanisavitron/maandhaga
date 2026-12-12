package com.maandhaga.service;

import java.util.List;

import com.maandhaga.dto.request.ColorRequest;
import com.maandhaga.dto.request.SizeRequest;
import com.maandhaga.dto.response.ColorDto;
import com.maandhaga.dto.response.SizeDto;

/** Admin CRUD of the size and colour catalogs. Entries used by a product variant cannot be deleted. */
public interface ProductAttributeService {

    List<SizeDto> listSizes();

    SizeDto createSize(SizeRequest request);

    SizeDto updateSize(Long id, SizeRequest request);

    void deleteSize(Long id);

    List<ColorDto> listColors();

    ColorDto createColor(ColorRequest request);

    ColorDto updateColor(Long id, ColorRequest request);

    void deleteColor(Long id);
}
