import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.decorators';
import { ServiceCategoryService } from '../services/service-category.service';
import { VehicleTypeService } from '../services/vehicle-type.service';
import { MaterialService } from '../services/material.service';
import { ServiceCityService } from '../services/service-city.service';

/**
 * Public reference reads. Catalog data (categories, vehicle types, materials, cities) is
 * non-sensitive and the Customer app needs it pre-booking — often before login — so these
 * are @Public. Only active rows are returned here; admins get inactive rows via the admin
 * endpoints. (Note: the M3 plan floated app-audience for these; public reads are the
 * simpler, standard choice for non-sensitive catalog data and avoid forcing login just to
 * render a category list.)
 */
@ApiTags('catalog')
@Controller('catalog')
@Public()
export class CatalogPublicController {
  constructor(
    private readonly categories: ServiceCategoryService,
    private readonly vehicleTypes: VehicleTypeService,
    private readonly materials: MaterialService,
    private readonly cities: ServiceCityService,
  ) {}

  @Get('categories')
  @ApiOperation({ summary: 'List active service categories.' })
  listCategories() {
    return this.categories.list();
  }

  @Get('vehicle-types')
  @ApiOperation({ summary: 'List active vehicle types (with compatibility attributes).' })
  listVehicleTypes() {
    return this.vehicleTypes.list();
  }

  @Get('materials')
  @ApiOperation({ summary: 'List active materials (optionally filtered by category).' })
  listMaterials(@Query('categoryId') categoryId?: string) {
    return this.materials.list({ categoryId });
  }

  @Get('materials/:id/compatible-vehicles')
  @ApiOperation({
    summary: 'Compute the compatible vehicle types for a material (§4.2), smallest first.',
  })
  compatibleVehicles(@Param('id') id: string) {
    return this.materials.compatibleVehicles(id);
  }

  @Get('cities')
  @ApiOperation({ summary: 'List active service cities.' })
  listCities() {
    return this.cities.list();
  }
}
