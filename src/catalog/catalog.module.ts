import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { ServiceCategoryEntity } from './entities/service-category.entity';
import { VehicleTypeEntity } from './entities/vehicle-type.entity';
import { MaterialEntity } from './entities/material.entity';
import { KycDocumentTypeEntity } from './entities/kyc-document-type.entity';
import { ServiceCityEntity } from './entities/service-city.entity';
import { CompanySettingsEntity } from './entities/company-settings.entity';
import { CompatibilityService } from './services/compatibility.service';
import { ServiceCategoryService } from './services/service-category.service';
import { VehicleTypeService } from './services/vehicle-type.service';
import { MaterialService } from './services/material.service';
import { KycDocumentTypeService } from './services/kyc-document-type.service';
import { ServiceCityService } from './services/service-city.service';
import { CompanySettingsService } from './services/company-settings.service';
import { CatalogPublicController } from './controllers/catalog-public.controller';
import { CategoriesAdminController } from './controllers/categories.admin.controller';
import { VehicleTypesAdminController } from './controllers/vehicle-types.admin.controller';
import { MaterialsAdminController } from './controllers/materials.admin.controller';
import { KycDocumentTypesAdminController } from './controllers/kyc-document-types.admin.controller';
import { ServiceCitiesAdminController } from './controllers/service-cities.admin.controller';
import { CompanySettingsAdminController } from './controllers/company-settings.admin.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ServiceCategoryEntity,
      VehicleTypeEntity,
      MaterialEntity,
      KycDocumentTypeEntity,
      ServiceCityEntity,
      CompanySettingsEntity,
    ]),
    AuthModule, // guards
    AuditModule, // audit service
  ],
  controllers: [
    CatalogPublicController,
    CategoriesAdminController,
    VehicleTypesAdminController,
    MaterialsAdminController,
    KycDocumentTypesAdminController,
    ServiceCitiesAdminController,
    CompanySettingsAdminController,
  ],
  providers: [
    CompatibilityService,
    ServiceCategoryService,
    VehicleTypeService,
    MaterialService,
    KycDocumentTypeService,
    ServiceCityService,
    CompanySettingsService,
  ],
  exports: [
    CompatibilityService,
    VehicleTypeService,
    MaterialService,
    ServiceCategoryService,
    CompanySettingsService,
    TypeOrmModule,
  ],
})
export class CatalogModule {}
